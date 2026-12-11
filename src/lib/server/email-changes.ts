import 'server-only';
import { db, logEvent } from './db';
import { SITE_URL } from './config';
import { sendEmail } from './email';
import { securityEvent } from './alerts';
import { addEmail } from './accounts';
import { randomToken, sha256 } from './lease';

/**
 * Email changes (#157). Adding an address or making one the default needs an approval link opened from
 * the current default address, then a confirmation link opened from the new address. Removing one
 * needs the approval only. Links are single use, stored as hashes and last LINK_MINUTES each.
 * The current default also gets a "Not you?" link that cancels the change and raises a security event.
 * Support can start a change from admin after checking identity (lost mailbox); that skips the approval.
 */

export type ChangeAction = 'add' | 'default' | 'remove';
export const LINK_MINUTES = 15;
/** How long the "Not you?" link keeps working, so a late click still reaches support. */
export const CANCEL_HOURS = 24;

export interface EmailChange {
  id: string;
  account_id: string;
  action: ChangeAction;
  email: string;
  identity_id: string | null;
  from_email: string;
  requested_by: string;
  note: string | null;
  created_at: Date;
  approve_expires_at: Date | null;
  confirm_expires_at: Date | null;
  approved_at: Date | null;
  confirmed_at: Date | null;
  cancelled_at: Date | null;
  cancel_reason: string | null;
  refused_at: Date | null;
}

export type ChangeStatus = 'awaiting_approval' | 'awaiting_confirmation' | 'done' | 'cancelled' | 'expired';

export function changeStatus(c: Pick<EmailChange, 'approved_at' | 'confirmed_at' | 'cancelled_at' | 'approve_expires_at' | 'confirm_expires_at'>, now = new Date()): ChangeStatus {
  if (c.confirmed_at) return 'done';
  if (c.cancelled_at) return 'cancelled';
  if (!c.approved_at) return c.approve_expires_at && c.approve_expires_at > now ? 'awaiting_approval' : 'expired';
  return c.confirm_expires_at && c.confirm_expires_at > now ? 'awaiting_confirmation' : 'expired';
}

export const STATUS_LABEL: Record<ChangeStatus, string> = {
  awaiting_approval: 'Waiting for approval from the current address',
  awaiting_confirmation: 'Waiting for confirmation from the new address',
  done: 'Done',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export function describeChange(action: ChangeAction, email: string): string {
  if (action === 'add') return `add ${email} to your Emruz account`;
  if (action === 'default') return `make ${email} the default email on your Emruz account`;
  return `remove ${email} from your Emruz account`;
}

const lower = (e: string) => e.trim().toLowerCase();
const link = (op: 'approve' | 'confirm' | 'cancel', token: string) => `${SITE_URL}/auth/email-change?op=${op}&token=${token}`;

/** Cancel whatever is still pending on the account (a new change replaces it). */
async function cancelPending(accountId: string, reason: 'replaced' | 'admin' | 'refused') {
  await db()`
    update email_changes set cancelled_at = now(), cancel_reason = ${reason}
    where account_id = ${accountId} and confirmed_at is null and cancelled_at is null`;
}

/** Start a change from the account page: the approval link goes to the current default address. */
export async function startEmailChange(
  account: { id: string; email: string },
  action: ChangeAction,
  emailInput: string,
  identityId: string | null = null,
): Promise<'sent' | 'failed'> {
  const email = lower(emailInput);
  const approve = randomToken(32);
  const cancel = randomToken(32);
  await cancelPending(account.id, 'replaced');
  await db()`
    insert into email_changes (account_id, action, email, identity_id, from_email, approve_hash, approve_expires_at, cancel_hash)
    values (${account.id}, ${action}, ${email}, ${identityId}, ${lower(account.email)}, ${sha256(approve)}, now() + make_interval(mins => ${LINK_MINUTES}), ${sha256(cancel)})`;
  await logEvent('email_change_requested', { action }, { accountId: account.id });
  try {
    await sendEmail(
      account.email,
      'Approve a change to your Emruz account',
      `Someone signed in to your Emruz account asked to ${describeChange(action, email)}.\n\n` +
        `Approve this change (the link works once, for ${LINK_MINUTES} minutes):\n${link('approve', approve)}\n\n` +
        (action === 'remove' ? '' : `After you approve, we send a confirmation link to ${email}. The change applies when that link is opened too.\n\n`) +
        `Not you? Cancel the change and tell us:\n${link('cancel', cancel)}\n\nThen sign in and review your account, or contact us at ${SITE_URL}/contact.`,
      { kind: 'account' },
    );
    return 'sent';
  } catch (e) {
    console.error('email change approval link failed', e);
    await db()`update email_changes set cancelled_at = now(), cancel_reason = 'replaced' where approve_hash = ${sha256(approve)}`;
    return 'failed';
  }
}

/** Whether the account's default is still what it was when the change started (a change is bound to it). */
async function stillCurrent(c: EmailChange): Promise<boolean> {
  const [a] = await db()<{ email: string }[]>`select email from accounts where id = ${c.account_id}`;
  return !!a && lower(a.email) === c.from_email;
}

async function voidChange(id: string, reason: 'stale' | 'taken') {
  await db()`update email_changes set cancelled_at = now(), cancel_reason = ${reason} where id = ${id}`;
}

async function sendConfirm(c: EmailChange): Promise<'confirm_sent' | 'failed'> {
  const token = randomToken(32);
  await db()`
    update email_changes set confirm_hash = ${sha256(token)}, confirm_expires_at = now() + make_interval(mins => ${LINK_MINUTES})
    where id = ${c.id}`;
  try {
    await sendEmail(
      c.email,
      'Confirm your email for Emruz',
      `Open this link within ${LINK_MINUTES} minutes to ${describeChange(c.action, c.email)}:\n${link('confirm', token)}\n\nIf you didn't ask for this, ignore this email.`,
      { kind: 'account' },
    );
    return 'confirm_sent';
  } catch (e) {
    console.error('email change confirmation link failed', e);
    return 'failed';
  }
}

async function taken(accountId: string, email: string): Promise<boolean> {
  const [other] = await db()`
    select 1 from accounts where lower(email) = ${email} and id <> ${accountId}
    union all
    select 1 from identities where lower(email) = ${email} and account_id <> ${accountId}
    limit 1`;
  return !!other;
}

export type ApproveResult = 'removed' | 'confirm_sent' | 'failed' | 'invalid' | 'stale' | 'taken';

/** The current default address approved the change. No session needed: the link itself is the proof. */
export async function approveEmailChange(token: string): Promise<ApproveResult> {
  const [c] = await db()<EmailChange[]>`
    update email_changes set approved_at = now(), approve_hash = null
    where approve_hash = ${sha256(token)} and approved_at is null and cancelled_at is null and approve_expires_at > now()
    returning *`;
  if (!c) return 'invalid';
  if (!(await stillCurrent(c))) {
    await voidChange(c.id, 'stale');
    return 'stale';
  }
  if (c.action === 'remove') {
    const removed = await db()`
      delete from identities where id = ${c.identity_id} and account_id = ${c.account_id} and provider = 'email'
        and lower(coalesce(email, '')) <> ${c.from_email}
        and (select count(*) from identities where account_id = ${c.account_id}) > 1`;
    if (!removed.count) {
      await voidChange(c.id, 'stale');
      return 'stale';
    }
    await db()`update email_changes set confirmed_at = now() where id = ${c.id}`;
    await logEvent('email_removed', { email: c.email }, { accountId: c.account_id });
    return 'removed';
  }
  if (await taken(c.account_id, c.email)) {
    await voidChange(c.id, 'taken');
    return 'taken';
  }
  return sendConfirm(c);
}

export type ConfirmResult = 'added' | 'default' | 'invalid' | 'signin' | 'stale' | 'taken';

/**
 * The new address confirmed. A change started by the account owner also needs that account signed in
 * on this browser (as before); one started by support doesn't, because the owner lost the old mailbox.
 */
export async function confirmEmailChange(token: string, signedInAccountId: string | null): Promise<ConfirmResult> {
  const hash = sha256(token);
  const [pending] = await db()<EmailChange[]>`
    select * from email_changes
    where confirm_hash = ${hash} and approved_at is not null and confirmed_at is null and cancelled_at is null and confirm_expires_at > now()`;
  if (!pending) return 'invalid';
  if (pending.requested_by === 'self' && signedInAccountId !== pending.account_id) return 'signin';
  const [c] = await db()<EmailChange[]>`
    update email_changes set confirmed_at = now(), confirm_hash = null
    where id = ${pending.id} and confirm_hash = ${hash} and confirmed_at is null and cancelled_at is null
    returning *`;
  if (!c) return 'invalid';
  if (!(await stillCurrent(c))) {
    await db()`update email_changes set confirmed_at = null, cancelled_at = now(), cancel_reason = 'stale' where id = ${c.id}`;
    return 'stale';
  }
  const makeDefault = c.action === 'default';
  if ((await addEmail(c.account_id, c.email, makeDefault)) === 'taken') {
    await db()`update email_changes set confirmed_at = null, cancelled_at = now(), cancel_reason = 'taken' where id = ${c.id}`;
    return 'taken';
  }
  // Support changed it because the old mailbox is lost: that address stops signing in, and every session ends,
  // so whoever holds the old mailbox or a session is out (Ship A review, sens-A2)
  if (c.requested_by !== 'self' && makeDefault && c.from_email !== c.email) {
    await db()`delete from identities where account_id = ${c.account_id} and provider = 'email' and lower(email) = ${c.from_email}`;
    await db()`delete from sessions where account_id = ${c.account_id}`;
    await logEvent('email_change_old_address_removed', { change: c.id }, { accountId: c.account_id });
  }
  if (makeDefault && c.from_email !== c.email) {
    await sendEmail(
      c.from_email,
      'Your Emruz email address was changed',
      `The default email address on your Emruz account was changed to ${c.email}.\n\nIf you did not make this change, contact us right away at ${SITE_URL}/contact.`,
      { kind: 'account' },
    ).catch((e) => console.error('email change notice failed', e));
  }
  return makeDefault ? 'default' : 'added';
}

export type CancelResult = 'cancelled' | 'already_done' | 'invalid';

/** "Not you?" from the current default address: cancel the change, sign the account out everywhere and raise a security event. */
export async function refuseEmailChange(token: string, ip: string | null = null): Promise<CancelResult> {
  const [c] = await db()<EmailChange[]>`
    update email_changes set refused_at = now(), cancel_hash = null,
      cancelled_at = case when confirmed_at is null and cancelled_at is null then now() else cancelled_at end,
      cancel_reason = case when confirmed_at is null and cancelled_at is null then 'refused' else cancel_reason end
    where cancel_hash = ${sha256(token)} and refused_at is null and created_at > now() - make_interval(hours => ${CANCEL_HOURS})
    returning *`;
  if (!c) return 'invalid';
  const applied = !!c.confirmed_at;
  // Whoever started it may have asked again since: a newer pending change stops too (Ship A review, edge-B2)
  await cancelPending(c.account_id, 'refused');
  // Whoever started it may hold a session on the account: sign every session out
  await db()`delete from sessions where account_id = ${c.account_id}`;
  await logEvent('email_change_refused', { action: c.action, applied }, { accountId: c.account_id });
  await securityEvent('email_change_refused', { accountId: c.account_id, action: c.action, applied, ip });
  return applied ? 'already_done' : 'cancelled';
}

/** Recent changes for the account page and the admin support page. */
export async function emailChangesFor(accountId: string, limit = 20): Promise<EmailChange[]> {
  return db()<EmailChange[]>`
    select id, account_id, action, email, identity_id, from_email, requested_by, note, created_at,
      approve_expires_at, confirm_expires_at, approved_at, confirmed_at, cancelled_at, cancel_reason, refused_at
    from email_changes where account_id = ${accountId} order by created_at desc limit ${limit}`;
}

/**
 * Support changes the default address for someone who lost the old mailbox, after checking identity
 * outside the site. The confirmation link still goes to the new address, so it must be theirs.
 */
export async function adminStartEmailChange(adminEmail: string, accountId: string, emailInput: string, note: string): Promise<'confirm_sent' | 'failed' | 'taken' | 'none'> {
  const email = lower(emailInput);
  const [a] = await db()<{ email: string }[]>`select email from accounts where id = ${accountId}`;
  if (!a) return 'none';
  if (await taken(accountId, email)) return 'taken';
  await cancelPending(accountId, 'admin');
  const [c] = await db()<EmailChange[]>`
    insert into email_changes (account_id, action, email, from_email, requested_by, note, approved_at)
    values (${accountId}, 'default', ${email}, ${lower(a.email)}, ${`admin:${adminEmail}`}, ${note.slice(0, 500)}, now())
    returning *`;
  await logEvent('email_change_by_support', { email, change: c.id }, { accountId, actor: `admin:${adminEmail}` });
  const sent = await sendConfirm(c);
  if (sent === 'confirm_sent') {
    await sendEmail(
      a.email,
      'Emruz support is changing your email address',
      `At your request, Emruz support started changing the default email on your account to ${email}. It changes when that address confirms.\n\nIf you did not ask for this, contact us right away at ${SITE_URL}/contact.`,
      { kind: 'account' },
    ).catch((e) => console.error('support email change notice failed', e));
  }
  return sent;
}

/** Support cancels a pending change (for example one the owner reports as not theirs). */
export async function adminCancelEmailChange(adminEmail: string, accountId: string, changeId: string): Promise<boolean> {
  const r = await db()`
    update email_changes set cancelled_at = now(), cancel_reason = 'admin', approve_hash = null, confirm_hash = null
    where id = ${changeId} and account_id = ${accountId} and confirmed_at is null and cancelled_at is null`;
  if (r.count) await logEvent('email_change_cancelled_by_support', {}, { accountId, actor: `admin:${adminEmail}` });
  return r.count > 0;
}
