import 'server-only';
import { db, logEvent } from './db';
import { sendEmail, sendEmailBatch } from './email';
import { CONFIRM_RESEND_DAYS } from './email-core';
import { consentText, type AiTools } from '@/lib/launch-shared';
import { confirmLinkFresh, csvRow, isProductKey, sendInChunks } from './launch/core';
import { checkLink, signedLink } from './launch/links';

/**
 * Waiting lists for any product (#113, #114). Products are rows in waitlist_products, added on
 * /admin/launch, so a new product needs no code change beyond placing the form.
 */
export interface WaitlistProduct {
  key: string;
  name: string;
  active: boolean;
  beta_places: number | null;
}

export async function waitlistProduct(key: unknown): Promise<WaitlistProduct | null> {
  if (!isProductKey(key)) return null;
  const [p] = await db()<WaitlistProduct[]>`select key, name, active, beta_places from waitlist_products where key = ${key}`;
  return p ?? null;
}

export async function waitlistProducts(): Promise<WaitlistProduct[]> {
  return db()<WaitlistProduct[]>`select key, name, active, beta_places from waitlist_products order by created_at`;
}

export async function addWaitlistProduct(key: string, name: string, betaPlaces: number | null, actor: string) {
  await db()`insert into waitlist_products (key, name, beta_places) values (${key}, ${name}, ${betaPlaces})
    on conflict (key) do update set name = excluded.name, beta_places = excluded.beta_places`;
  await logEvent('waitlist_product_saved', { key, name, betaPlaces }, { actor });
}

export async function setWaitlistProductActive(key: string, active: boolean, actor: string) {
  await db()`update waitlist_products set active = ${active} where key = ${key}`;
  await logEvent('waitlist_product_saved', { key, active }, { actor });
}

export interface JoinOptions {
  source: string | null;
  aiTools: AiTools | null;
  beta: boolean;
  betaUse: string | null;
}

/** Start (or restart) a double opt-in sign-up and send the confirmation email. */
export async function joinWaitlist(product: WaitlistProduct, email: string, opts: JoinOptions) {
  const consent = consentText(product.name);
  const applying = !!(opts.beta && product.beta_places);
  // Something a confirmed member would have to confirm; an empty request leaves any pending change alone
  const changes = !!opts.aiTools || applying;
  const [row] = await db()<{ id: string; confirmed_at: Date | null; left_at: Date | null; pending_ms: string | null }[]>`
    insert into waitlist (product, email, consent_text, source, ai_tools, beta_use, beta_status)
    values (${product.key}, ${email}, ${consent}, ${opts.source}, ${opts.aiTools}, ${opts.beta ? opts.betaUse : null},
      ${opts.beta && product.beta_places ? 'applied' : null})
    -- Anyone can type an address, so a confirmed entry keeps its answers and beta application; new answers
    -- wait as pending until the member confirms them from their email (#125, inj-3)
    on conflict (product, email) do update set
      pending_ai_tools = case when waitlist.confirmed_at is not null and ${changes} then excluded.ai_tools else waitlist.pending_ai_tools end,
      pending_beta_use = case when waitlist.confirmed_at is not null and ${changes} then excluded.beta_use else waitlist.pending_beta_use end,
      pending_beta = case when waitlist.confirmed_at is not null and ${changes} then ${applying} else waitlist.pending_beta end,
      pending_at = case when waitlist.confirmed_at is not null and ${changes} then now() else waitlist.pending_at end,
      consent_text = case when waitlist.confirmed_at is null then excluded.consent_text else waitlist.consent_text end,
      source = coalesce(waitlist.source, excluded.source),
      ai_tools = case when waitlist.confirmed_at is null then coalesce(excluded.ai_tools, waitlist.ai_tools) else waitlist.ai_tools end,
      beta_use = case when waitlist.confirmed_at is null then coalesce(excluded.beta_use, waitlist.beta_use) else waitlist.beta_use end,
      beta_status = case when waitlist.confirmed_at is null then coalesce(waitlist.beta_status, excluded.beta_status) else waitlist.beta_status end,
      -- Unconfirmed sign-ups are purged 7 days after the latest request (#149)
      created_at = case when waitlist.confirmed_at is null then now() else waitlist.created_at end
    returning id, confirmed_at, left_at, floor(extract(epoch from pending_at) * 1000)::bigint::text as pending_ms`;
  if (row.confirmed_at && !row.left_at) {
    // Already on the list: only a change to confirm by email, if there is one
    if (!changes || !row.pending_ms) return;
    const lines = [
      opts.aiTools ? `AI tools: ${opts.aiTools}` : '',
      applying ? `Apply for the beta${opts.betaUse ? `: ${opts.betaUse}` : ''}` : '',
    ].filter(Boolean);
    await sendEmail(
      email,
      `Confirm your changes on the ${product.name} list`,
      `Someone, hopefully you, asked to change your ${product.name} waiting list entry:

${lines.join('\n')}

To make these changes: ${signedLink('waitlist-update', row.id, row.pending_ms)}

If you did not ask for this, ignore this email and nothing changes.

Emruz`,
      { kind: 'waitlist-confirm', oncePerDays: CONFIRM_RESEND_DAYS, scope: `${product.key}:update` },
    );
    return;
  }
  await sendEmail(
    email,
    `Confirm your place on the ${product.name} list`,
    `Please confirm that you want to join the ${product.name} waiting list:

${signedLink('waitlist-confirm', row.id, String(Date.now()))}

You agree to: ${consent}

If you did not ask for this, ignore this email and you will not hear from us.
To leave the list later: ${signedLink('waitlist-leave', row.id)}

Emruz`,
    { kind: 'waitlist-confirm', oncePerDays: CONFIRM_RESEND_DAYS, scope: product.key },
  );
}

const nameOf = async (product: string) => (await waitlistProduct(product))?.name ?? product;

export type ConfirmResult = { ok: true; name: string } | { ok: false; reason: 'invalid' | 'expired' | 'left' };

/**
 * Confirm a sign-up from its signed link, which carries the request time (#125, edge-8): it works for
 * CONFIRM_LINK_DAYS, and a link from before the person left the list doesn't put them back on it.
 */
export async function confirmWaitlist(id: unknown, sig: unknown, t: unknown, now = Date.now()): Promise<ConfirmResult> {
  if (typeof t !== 'string' || !checkLink('waitlist-confirm', id, sig, t)) return { ok: false, reason: 'invalid' };
  if (!confirmLinkFresh(t, now)) return { ok: false, reason: 'expired' };
  const [row] = await db()<{ product: string }[]>`
    update waitlist set confirmed_at = coalesce(confirmed_at, now()), left_at = null,
      ai_tools = coalesce(pending_ai_tools, ai_tools),
      beta_use = coalesce(pending_beta_use, beta_use),
      beta_status = case when pending_beta and beta_status is null then 'applied' else beta_status end,
      pending_ai_tools = null, pending_beta_use = null, pending_beta = null, pending_at = null
    where id = ${id} and (left_at is null or left_at < to_timestamp(${Number(t)} / 1000.0)) returning product`;
  if (row) return { ok: true, name: await nameOf(row.product) };
  const [any] = await db()`select 1 from waitlist where id = ${id}`;
  return { ok: false, reason: any ? 'left' : 'invalid' };
}

export type UpdateResult = { ok: true; name: string } | { ok: false; reason: 'invalid' | 'expired' | 'replaced' };

/**
 * Apply a confirmed member's pending changes from the emailed link (#125, inj-3). The link names the
 * request time, so only the latest request applies, for CONFIRM_LINK_DAYS.
 */
export async function confirmWaitlistUpdate(id: unknown, sig: unknown, t: unknown, now = Date.now()): Promise<UpdateResult> {
  if (typeof t !== 'string' || !checkLink('waitlist-update', id, sig, t)) return { ok: false, reason: 'invalid' };
  if (!confirmLinkFresh(t, now)) return { ok: false, reason: 'expired' };
  const [row] = await db()<{ product: string }[]>`
    update waitlist set ai_tools = coalesce(pending_ai_tools, ai_tools),
      beta_use = coalesce(pending_beta_use, beta_use),
      beta_status = case when pending_beta and beta_status is null then 'applied' else beta_status end,
      pending_ai_tools = null, pending_beta_use = null, pending_beta = null, pending_at = null
    where id = ${id} and confirmed_at is not null and left_at is null and pending_at is not null
      and floor(extract(epoch from pending_at) * 1000)::bigint = ${Number(t)}
    returning product`;
  return row ? { ok: true, name: await nameOf(row.product) } : { ok: false, reason: 'replaced' };
}

/** The list a leave link is for, without changing anything: the page asks before leaving (#125, edge-8). */
export async function waitlistForLeaveLink(id: unknown, sig: unknown): Promise<{ name: string; left: boolean } | null> {
  if (!checkLink('waitlist-leave', id, sig)) return null;
  const [row] = await db()<{ product: string; left_at: Date | null }[]>`select product, left_at from waitlist where id = ${id}`;
  return row ? { name: await nameOf(row.product), left: !!row.left_at } : null;
}

/** Leave the list: only from the page's button (a POST), so a link scanner opening the email can't do it. */
export async function leaveWaitlist(id: unknown, sig: unknown): Promise<string | null> {
  if (!checkLink('waitlist-leave', id, sig)) return null;
  const [row] = await db()<{ product: string }[]>`
    update waitlist set left_at = coalesce(left_at, now()) where id = ${id} returning product`;
  return row ? nameOf(row.product) : null;
}

/** A member's signed link to leave the list, for emails. */
export const leaveLink = (waitlistId: string) => signedLink('waitlist-leave', waitlistId);

// ---------- Admin ----------

export interface WaitlistStats {
  confirmed: number;
  unconfirmed: number;
  left: number;
  bySource: { source: string; count: number }[];
  byTools: { ai_tools: string; count: number }[];
}

export async function waitlistStats(product: string): Promise<WaitlistStats> {
  const [c] = await db()<{ confirmed: number; unconfirmed: number; left: number }[]>`
    select count(*) filter (where confirmed_at is not null and left_at is null)::int as confirmed,
      count(*) filter (where confirmed_at is null and left_at is null)::int as unconfirmed,
      count(*) filter (where left_at is not null)::int as left
    from waitlist where product = ${product}`;
  const bySource = await db()<{ source: string; count: number }[]>`
    select coalesce(source, 'unknown') as source, count(*)::int as count from waitlist
    where product = ${product} and confirmed_at is not null and left_at is null group by 1 order by 2 desc`;
  const byTools = await db()<{ ai_tools: string; count: number }[]>`
    select coalesce(ai_tools, 'not answered') as ai_tools, count(*)::int as count from waitlist
    where product = ${product} and confirmed_at is not null and left_at is null group by 1 order by 2 desc`;
  return { ...c, bySource, byTools };
}

/** The whole list as CSV, for export from admin. */
export async function waitlistCsv(product: string): Promise<string> {
  const rows = await db()<Record<string, unknown>[]>`
    select email, created_at, confirmed_at, left_at, source, ai_tools, beta_status, beta_use from waitlist
    where product = ${product} order by created_at`;
  const head = ['email', 'joined', 'confirmed', 'left', 'source', 'ai_tools', 'beta', 'beta_use'];
  return [csvRow(head), ...rows.map((r) => csvRow(Object.values(r)))].join('\r\n') + '\r\n';
}

/** Confirmed members who haven't left. */
export async function activeMembers(product: string): Promise<{ id: string; email: string }[]> {
  return db()<{ id: string; email: string }[]>`
    select id, email from waitlist where product = ${product} and confirmed_at is not null and left_at is null`;
}

export type NotifyResult = { ok: true; sent: number; failed: number } | { ok: false; reason: 'already_sent' | 'unknown_product' };

/** Members who haven't had the launch notice. */
export async function unnotified(product: string): Promise<number> {
  const [r] = await db()<{ n: number }[]>`select count(*)::int as n from waitlist
    where product = ${product} and confirmed_at is not null and left_at is null and launch_mailed_at is null`;
  return r.n;
}

/**
 * "Notify the list" at launch: once per member, logged (#125, edge-3). Each member is marked when their
 * email goes; after a failed batch, sending again reaches only those not yet notified.
 */
export async function notifyLaunch(productKey: string, subject: string, body: string, actor: string): Promise<NotifyResult> {
  const product = await waitlistProduct(productKey);
  if (!product) return { ok: false, reason: 'unknown_product' };
  const claimed = await db()`insert into waitlist_notices (product, kind, sent_by) values (${product.key}, 'launch', ${actor})
    on conflict do nothing returning product`;
  if (!claimed.length && !(await unnotified(product.key))) return { ok: false, reason: 'already_sent' };
  const { sent, failed } = await sendInChunks<{ id: string; email: string }>({
    claim: (n) => db()<{ id: string; email: string }[]>`
      update waitlist set launch_mailed_at = now() where id in (
        select id from waitlist where product = ${product.key} and confirmed_at is not null and left_at is null and launch_mailed_at is null
        order by created_at limit ${n} for update skip locked)
      returning id, email`,
    unclaim: (ids) => db()`update waitlist set launch_mailed_at = null where id = any(${ids})`,
    mail: (m) => ({ to: m.email, subject, text: `${body}\n\nTo leave the ${product.name} list: ${leaveLink(m.id)}\n\nEmruz` }),
    send: sendEmailBatch,
  });
  await db()`update waitlist_notices set sent_count = sent_count + ${sent} where product = ${product.key} and kind = 'launch'`;
  await logEvent('waitlist_notified', { product: product.key, sent, failed }, { actor });
  return { ok: true, sent, failed };
}

export async function launchNotice(product: string): Promise<{ sent_at: Date; sent_count: number; sent_by: string | null } | null> {
  const [n] = await db()<{ sent_at: Date; sent_count: number; sent_by: string | null }[]>`
    select sent_at, sent_count, sent_by from waitlist_notices where product = ${product} and kind = 'launch'`;
  return n ?? null;
}
