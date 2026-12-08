import 'server-only';
import { db, logEvent } from './db';
import { sendEmail, sendEmailBatch } from './email';
import { CONFIRM_RESEND_DAYS } from './email-core';
import { consentText, type AiTools } from '@/lib/launch-shared';
import { csvRow, isProductKey } from './launch/core';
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
  const [row] = await db()<{ id: string; confirmed_at: Date | null; left_at: Date | null }[]>`
    insert into waitlist (product, email, consent_text, source, ai_tools, beta_use, beta_status)
    values (${product.key}, ${email}, ${consent}, ${opts.source}, ${opts.aiTools}, ${opts.beta ? opts.betaUse : null},
      ${opts.beta && product.beta_places ? 'applied' : null})
    on conflict (product, email) do update set
      consent_text = excluded.consent_text,
      source = coalesce(waitlist.source, excluded.source),
      ai_tools = coalesce(excluded.ai_tools, waitlist.ai_tools),
      beta_use = coalesce(excluded.beta_use, waitlist.beta_use),
      beta_status = coalesce(waitlist.beta_status, excluded.beta_status),
      -- Unconfirmed sign-ups are purged 7 days after the latest request (#149)
      created_at = case when waitlist.confirmed_at is null then now() else waitlist.created_at end
    returning id, confirmed_at, left_at`;
  if (row.confirmed_at && !row.left_at) return; // already on the list
  await sendEmail(
    email,
    `Confirm your place on the ${product.name} list`,
    `Please confirm that you want to join the ${product.name} waiting list:

${signedLink('waitlist-confirm', row.id)}

You agree to: ${consent}

If you did not ask for this, ignore this email and you will not hear from us.
To leave the list later: ${signedLink('waitlist-leave', row.id)}

Emruz`,
    { kind: 'waitlist-confirm', oncePerDays: CONFIRM_RESEND_DAYS, scope: product.key },
  );
}

const nameOf = async (product: string) => (await waitlistProduct(product))?.name ?? product;

/** Confirm a sign-up from its signed link; returns the product name, or null for a bad link. */
export async function confirmWaitlist(id: unknown, sig: unknown): Promise<string | null> {
  if (!checkLink('waitlist-confirm', id, sig)) return null;
  const [row] = await db()<{ product: string }[]>`
    update waitlist set confirmed_at = coalesce(confirmed_at, now()), left_at = null where id = ${id} returning product`;
  return row ? nameOf(row.product) : null;
}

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

export type NotifyResult = { ok: true; sent: number } | { ok: false; reason: 'already_sent' | 'unknown_product' };

/** "Notify the list" at launch: sent once per product, logged; a second send is refused. */
export async function notifyLaunch(productKey: string, subject: string, body: string, actor: string): Promise<NotifyResult> {
  const product = await waitlistProduct(productKey);
  if (!product) return { ok: false, reason: 'unknown_product' };
  const claimed = await db()`insert into waitlist_notices (product, kind, sent_by) values (${product.key}, 'launch', ${actor})
    on conflict do nothing returning product`;
  if (!claimed.length) return { ok: false, reason: 'already_sent' };
  const members = await activeMembers(product.key);
  const sent = await sendEmailBatch(
    members.map((m) => ({ to: m.email, subject, text: `${body}\n\nTo leave the ${product.name} list: ${leaveLink(m.id)}\n\nEmruz` })),
  );
  await db()`update waitlist_notices set sent_count = ${sent} where product = ${product.key} and kind = 'launch'`;
  await logEvent('waitlist_notified', { product: product.key, sent, members: members.length }, { actor });
  return { ok: true, sent };
}

export async function launchNotice(product: string): Promise<{ sent_at: Date; sent_count: number; sent_by: string | null } | null> {
  const [n] = await db()<{ sent_at: Date; sent_count: number; sent_by: string | null }[]>`
    select sent_at, sent_count, sent_by from waitlist_notices where product = ${product} and kind = 'launch'`;
  return n ?? null;
}
