// Product launches (#114): waiting lists, the founder's offer, the command-line beta and its
// licences. Pure functions; tests load this file directly.
import crypto from 'node:crypto';
import type { FounderTerms } from '../founder-core';


export const DAY = 86_400_000;
/** Days between closing the founder's offer and charging (the launch notice window). */
export const NOTICE_DAYS = 7;
/** Days a place is held after a failed charge before it is released. */
export const PAYMENT_HOLD_DAYS = 14;
/** Beta reminder: this many days before the beta offer ends. */
export const BETA_REMINDER_DAYS = 3;
/** How long a beta lease lasts between check-ins. */
export const BETA_LEASE_DAYS = 14;
/** Computers per licence. */
export const LICENCE_DEVICES = 3;
/** Failed charge attempts (one per tick) before a reservation moves to payment_due with its error shown in admin (#125). */
export const MAX_CHARGE_ATTEMPTS = 3;
/** Days a waiting-list confirmation link works (#125); unconfirmed sign-ups are purged after 7 days too. */
export const CONFIRM_LINK_DAYS = 7;

export const AUDIENCES = ['founders', 'beta', 'waitlist'] as const;
export type Audience = (typeof AUDIENCES)[number];
export const AUDIENCE_LABEL: Record<Audience, string> = {
  founders: "Founder's reservations",
  beta: 'Beta testers',
  waitlist: 'Waiting list',
};
export const isAudience = (v: unknown): v is Audience => typeof v === 'string' && (AUDIENCES as readonly string[]).includes(v);

export const isProductKey = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v);

/** A page path the sign-up came from, or null. Only same-site paths are kept. */
export function cleanSource(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const p = v.trim().toLowerCase().split(/[?#]/)[0];
  return /^\/[a-z0-9/_-]{0,99}$/.test(p) ? p : null;
}

// ---------- Founder's offer ----------

/** Reservation states that hold a place. */
export const HOLDS_PLACE = ['reserved', 'charging', 'payment_due', 'paid'] as const;
export type ReservationStatus = 'reserved' | 'cancelled' | 'charging' | 'payment_due' | 'paid' | 'released' | 'project_cancelled';

/** product_offers.founder_cap is no longer read: places and the last day are site settings (#138). */
export interface OfferRow {
  is_open: boolean;
  closed_at: Date | string | null;
  charge_at: Date | string | null;
  cancelled_at: Date | string | null;
}

export type OfferPhase = 'off' | 'open' | 'closing' | 'launched' | 'cancelled';

const t = (d: Date | string | null) => (d === null ? null : new Date(d).getTime());

/**
 * off: not switched on yet. open: taking reservations. closing: closed, the notice window
 * runs until the charge. launched: charge day has passed. cancelled: project cancelled.
 */
export function offerPhase(o: OfferRow, now = Date.now()): OfferPhase {
  if (o.cancelled_at) return 'cancelled';
  const charge = t(o.charge_at);
  if (o.closed_at && charge !== null) return now >= charge ? 'launched' : 'closing';
  return o.is_open ? 'open' : 'off';
}

export const placesLeft = (cap: number, taken: number) => Math.max(0, cap - taken);

export type ReserveCheck = { ok: true } | { ok: false; reason: 'not_open' | 'closed' | 'full' | 'already' };

/** The last day has passed (on sale through 23:59:59 UTC), as founderExpired in founder-core. */
function pastLastDay(until: string, now: number): boolean {
  const end = /^\d{4}-\d{2}-\d{2}$/.test(until) ? Date.parse(`${until}T23:59:59.999Z`) : NaN;
  return !Number.isFinite(end) || now > end;
}

/** Reservations stop at the founder places or after the last day (#138), whichever comes first. */
export function canReserve(o: OfferRow, taken: number, alreadyHolds: boolean, terms: FounderTerms, now = Date.now()): ReserveCheck {
  if (offerPhase(o, now) !== 'open') return { ok: false, reason: 'not_open' };
  if (pastLastDay(terms.until, now)) return { ok: false, reason: 'closed' };
  if (alreadyHolds) return { ok: false, reason: 'already' };
  if (taken >= terms.places) return { ok: false, reason: 'full' };
  return { ok: true };
}

/** When cards are charged: NOTICE_DAYS after the offer is closed. */
export const chargeAtFor = (closedAt: Date | number) => new Date(new Date(closedAt).getTime() + NOTICE_DAYS * DAY);

/** A failed charge keeps the place for PAYMENT_HOLD_DAYS, then it is released. */
export const holdExpired = (dueSince: Date | string, now = Date.now()) => now >= new Date(dueSince).getTime() + PAYMENT_HOLD_DAYS * DAY;

export const isCancellable = (s: ReservationStatus) => s === 'reserved';

// ---------- Beta ----------

/** End of the beta testers' offer window: windowDays after launch (charge day). */
export const betaWindowEnd = (chargeAt: Date | string, windowDays: number) => new Date(new Date(chargeAt).getTime() + windowDays * DAY);

/** The reminder goes BETA_REMINDER_DAYS before the window ends, once. */
export function betaReminderDue(chargeAt: Date | string | null, windowDays: number, remindedAt: Date | string | null, now = Date.now()): boolean {
  if (!chargeAt || remindedAt) return false;
  const end = betaWindowEnd(chargeAt, windowDays).getTime();
  return now >= end - BETA_REMINDER_DAYS * DAY && now < end;
}

export interface LicenceRow {
  kind: 'beta' | 'lifetime';
  status: 'active' | 'expired' | 'revoked';
  expires_at: Date | string | null;
}

export type LicenceProblem = 'revoked' | 'expired';

/** Why a licence can't get a lease now, or null. A beta licence ends with the beta window. */
export function licenceProblem(l: LicenceRow, now = Date.now()): LicenceProblem | null {
  if (l.status === 'revoked') return 'revoked';
  if (l.status === 'expired') return 'expired';
  if (l.kind === 'beta' && l.expires_at && now >= new Date(l.expires_at).getTime()) return 'expired';
  return null;
}

/** Lease end: lifetime leases don't expire offline; beta leases last BETA_LEASE_DAYS, never past the licence end. */
export const PERPETUAL = '9999-12-31T00:00:00Z';
export function leaseEnd(l: LicenceRow, now = Date.now()): string {
  if (l.kind === 'lifetime') return PERPETUAL;
  const end = now + BETA_LEASE_DAYS * DAY;
  const cap = l.expires_at ? new Date(l.expires_at).getTime() : end;
  return iso(Math.min(end, cap));
}

// ---------- Licence keys and leases ----------

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** Licence key prefix and lease token prefix per product. Motiv Pro keeps its own (MOTIV, MOTIV2). */
export const LICENCE_PREFIX: Record<string, { key: string; lease: string }> = {
  'motiv-brain': { key: 'BRAIN', lease: 'BRAIN1' },
};

export function newLicenceKey(product: string): string {
  const p = LICENCE_PREFIX[product];
  if (!p) throw new Error(`No licence prefix for ${product}`);
  let b = '';
  for (const x of crypto.randomBytes(16)) b += CROCKFORD[x % 32];
  return `${p.key}-${b.slice(0, 4)}-${b.slice(4, 8)}-${b.slice(8, 12)}-${b.slice(12)}`;
}

/** Canonical form of a key a client sent (dashes optional, any case), or null. */
export function normalizeLicenceKey(product: string, input: unknown): string | null {
  const p = LICENCE_PREFIX[product];
  if (!p) return null;
  const c = String(input ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (!c.startsWith(p.key)) return null;
  const body = c.slice(p.key.length).replace(/O/g, '0').replace(/[IL]/g, '1');
  if (body.length !== 16 || [...body].some((ch) => !CROCKFORD.includes(ch))) return null;
  return `${p.key}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12)}`;
}

export const iso = (d: Date | number | string) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z');

export interface ProductLeasePayload {
  v: 1;
  product: string;
  lease_id: string;
  key: string;
  device: string;
  kind: 'beta' | 'lifetime';
  issued_at: string;
  lease_expires: string;
  server_time: string;
  perpetual: boolean;
}

/**
 * <PREFIX>.<kid>.<base64url payload>.<base64url signature>. The signature covers "<PREFIX>." and
 * the payload, so a token can't be relabelled as a Motiv lease (MOTIV2 signs the payload alone).
 */
export function signProductLease(privateKey: crypto.KeyObject, kid: string, payload: ProductLeasePayload): string {
  const prefix = LICENCE_PREFIX[payload.product]?.lease;
  if (!prefix) throw new Error(`No lease prefix for ${payload.product}`);
  const json = Buffer.from(JSON.stringify(payload));
  const sig = crypto.sign(null, Buffer.concat([Buffer.from(`${prefix}.`), json]), privateKey);
  return `${prefix}.${kid}.${json.toString('base64url')}.${sig.toString('base64url')}`;
}

/** Checks a token against a public key; returns the payload or null. */
export function verifyProductLease(publicKey: crypto.KeyObject, token: string): ProductLeasePayload | null {
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [prefix, , body, sig] = parts;
  const json = Buffer.from(body, 'base64url');
  let payload: ProductLeasePayload;
  try {
    payload = JSON.parse(json.toString('utf8'));
  } catch {
    return null;
  }
  if (LICENCE_PREFIX[payload.product]?.lease !== prefix) return null;
  const ok = crypto.verify(null, Buffer.concat([Buffer.from(`${prefix}.`), json]), publicKey, Buffer.from(sig, 'base64url'));
  return ok ? payload : null;
}

export const validDeviceId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(v);

// ---------- Admin ----------

/** One CSV field: quoted, with formula characters neutralised for spreadsheets. */
export function csvField(v: unknown): string {
  let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
export const csvRow = (fields: unknown[]) => fields.map(csvField).join(',');

export const dollars = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`);

/** The beta testers' offer is open from release (charge day) until the beta window ends. */
export function betaOfferOpen(o: OfferRow & { beta_cents: number | null; beta_window_days: number }, now = Date.now()): boolean {
  return !!(o.beta_cents && o.charge_at && offerPhase(o, now) === 'launched' && now < betaWindowEnd(o.charge_at, o.beta_window_days).getTime());
}

// ---------- Signed links and hashed keys ----------

export type LinkPurpose = 'waitlist-confirm' | 'waitlist-leave' | 'waitlist-update' | 'reservation-cancel';

/** Signature for a link: HMAC-SHA256 over purpose and record id, base64url, 32 characters. Nothing is stored. */
export function linkSignature(secret: string, purpose: LinkPurpose, id: string, t?: string): string {
  return crypto.createHmac('sha256', secret).update(`${purpose}:${id}${t === undefined ? '' : `:${t}`}`).digest('base64url').slice(0, 32);
}

export function linkValid(secret: string, purpose: LinkPurpose, id: unknown, sig: unknown, t?: unknown): boolean {
  if (typeof id !== 'string' || typeof sig !== 'string' || !/^[0-9a-f-]{36}$/.test(id) || sig.length !== 32) return false;
  if (t !== undefined && (typeof t !== 'string' || !/^\d{1,15}$/.test(t))) return false;
  const want = Buffer.from(linkSignature(secret, purpose, id, t as string | undefined));
  const got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

/** Query string for a signed link. */
/** A link's query string. `t` (request time in ms) is signed too, for links that expire (#125). */
export const signedQuery = (secret: string, purpose: LinkPurpose, id: string, t?: string) =>
  `id=${id}${t === undefined ? '' : `&t=${t}`}&sig=${linkSignature(secret, purpose, id, t)}`;

/** A waiting-list confirmation link is good for CONFIRM_LINK_DAYS from the request (#125). */
export const confirmLinkFresh = (t: string, now = Date.now()) => {
  const at = Number(t);
  return Number.isSafeInteger(at) && at <= now + 60_000 && now - at <= CONFIRM_LINK_DAYS * DAY;
};

/** Run fn over items, at most `limit` at a time, in order of start (#125). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export interface Mail { to: string; subject: string; text: string }

/**
 * Send a one-off email to a group, 100 at a time, marking each recipient when their email goes (#125).
 * `claim` marks and returns up to n unsent rows; `unclaim` clears the mark when their batch fails, so
 * the next run retries only those. Stops at the first failed batch or when `more` says time is up.
 */
export async function sendInChunks<Row extends { id: string }>(opts: {
  claim: (n: number) => Promise<Row[]>;
  unclaim: (ids: string[]) => Promise<unknown>;
  /** Marks rows as sent once their batch went, when claim only reserves them. */
  confirm?: (ids: string[]) => Promise<unknown>;
  mail: (row: Row) => Mail;
  send: (mails: Mail[]) => Promise<number>;
  more?: () => boolean;
}): Promise<{ sent: number; failed: number }> {
  const CHUNK = 100;
  let sent = 0;
  let failed = 0;
  while (!opts.more || opts.more()) {
    const rows = await opts.claim(CHUNK);
    if (!rows.length) break;
    let n = 0;
    try {
      n = await opts.send(rows.map(opts.mail));
    } catch (e) {
      console.error('email batch failed', e);
    }
    if (n < rows.length) {
      await opts.unclaim(rows.map((r) => r.id));
      failed += rows.length;
      break;
    }
    if (opts.confirm) await opts.confirm(rows.map((r) => r.id));
    sent += n;
    if (rows.length < CHUNK) break;
  }
  return { sent, failed };
}

/** How a licence key is stored: SHA-256 of its canonical form. */
export const keyHash = (canonicalKey: string) => crypto.createHash('sha256').update(canonicalKey, 'utf8').digest('hex');
export const keyLast4 = (canonicalKey: string) => canonicalKey.slice(-4);
