import 'server-only';
import { randomUUID } from 'node:crypto';
import { SITE_URL } from '../config';
import { db, logEvent } from '../db';
import { sendEmail } from '../email';
import { signingKey } from '../lease';
import type { ApiResult } from '../licensing';
import {
  iso, keyHash, keyLast4, leaseEnd, LICENCE_DEVICES, licenceProblem, newLicenceKey, signProductLease, validDeviceId, type LicenceRow,
} from './core';

/**
 * Licences for products other than Motiv Pro (#114): the Motiv Brain command-line beta and
 * lifetime licences. Leases are signed with the Motiv licence key but carry their own prefix
 * (BRAIN1), and the signature covers it, so Motiv never accepts them.
 */
export interface ProductLicence extends LicenceRow {
  id: string;
  product: string;
  key_last4: string | null;
  email: string;
  account_id: string | null;
  source: string;
}

export interface NewLicence {
  product: string;
  email: string;
  accountId: string | null;
  kind: 'beta' | 'lifetime';
  source: 'beta' | 'founder' | 'beta_offer' | 'staff';
  expiresAt?: Date | null;
  reservationId?: string | null;
  paymentIntent?: string | null;
  invoiceId?: string | null;
  checkoutSession?: string | null;
}

/**
 * Create a licence and return its key, which exists only in this return value and the email it is
 * sent in: the database keeps a hash and the last four characters. A checkout session or reservation
 * already turned into a licence returns { key: null, created: false } (a unique index on each holds this
 * under concurrent calls, #125).
 */
export async function createLicence(l: NewLicence, actor: string): Promise<{ key: string | null; created: boolean }> {
  if (l.reservationId) {
    const [had] = await db()`select 1 from product_licences where reservation_id = ${l.reservationId}`;
    if (had) return { key: null, created: false };
  }
  const key = newLicenceKey(l.product);
  const rows = await db()`
    insert into product_licences (product, key_hash, key_last4, email, account_id, kind, source, expires_at, reservation_id,
      stripe_payment_intent_id, stripe_invoice_id, checkout_session)
    values (${l.product}, ${keyHash(key)}, ${keyLast4(key)}, ${l.email.toLowerCase()}, ${l.accountId}, ${l.kind}, ${l.source}, ${l.expiresAt ?? null},
      ${l.reservationId ?? null}, ${l.paymentIntent ?? null}, ${l.invoiceId ?? null}, ${l.checkoutSession ?? null})
    on conflict do nothing
    returning id`;
  if (!rows.length) return { key: null, created: false };
  await logEvent('licence_created', { product: l.product, kind: l.kind, source: l.source }, { accountId: l.accountId, actor });
  return { key, created: true };
}

/** Lost or exposed key: issue a new one, end the old one, free its computers, and email the new key. */
export async function replaceKey(id: string, productName: string, actor: string): Promise<string | null> {
  const [l] = await db()<{ product: string; email: string; kind: 'beta' | 'lifetime'; status: string }[]>`
    select product, email, kind, status from product_licences where id = ${id}`;
  if (!l) return 'Licence not found.';
  if (l.status === 'revoked') return 'This licence is revoked.';
  const key = newLicenceKey(l.product);
  await db()`update product_licences set key_hash = ${keyHash(key)}, key_last4 = ${keyLast4(key)}, updated_at = now() where id = ${id}`;
  await db()`delete from product_licence_devices where licence_id = ${id}`;
  await logEvent('licence_key_replaced', { id }, { actor });
  await licenceEmail(l.email, productName, key, l.kind, true);
  return null;
}

export interface LicenceListRow {
  id: string;
  email: string;
  kind: string;
  source: string;
  status: string;
  key_last4: string | null;
  expires_at: Date | null;
  devices: number;
  last_seen: Date | null;
  created_at: Date;
}

export async function licenceList(product: string): Promise<LicenceListRow[]> {
  return db()<LicenceListRow[]>`
    select l.id, l.email, l.kind, l.source, l.status, l.key_last4, l.expires_at, l.created_at,
      (select count(*)::int from product_licence_devices d where d.licence_id = l.id) as devices,
      (select max(d.last_seen) from product_licence_devices d where d.licence_id = l.id) as last_seen
    from product_licences l where l.product = ${product} order by l.created_at desc limit 1000`;
}

/** Turn a beta licence into a lifetime one, keeping its key. False if it was already lifetime (a second payment, #125). */
export async function upgradeBetaLicence(id: string, paymentIntent: string | null, checkoutSession: string, actor: string): Promise<boolean> {
  const rows = await db()`update product_licences set kind = 'lifetime', source = 'beta_offer', status = 'active', expires_at = null,
    stripe_payment_intent_id = ${paymentIntent}, checkout_session = ${checkoutSession}, updated_at = now() where id = ${id} and kind = 'beta'
    returning id`;
  if (!rows.length) return false;
  await logEvent('licence_upgraded', { id }, { actor });
  return true;
}

export async function revokeLicences(where: { paymentIntent?: string | null; invoiceId?: string | null }, category: string): Promise<number> {
  const rows = await db()<{ id: string; email: string; product: string }[]>`
    update product_licences set status = 'revoked', updated_at = now()
    where status <> 'revoked' and (
      (${where.paymentIntent ?? null}::text is not null and stripe_payment_intent_id = ${where.paymentIntent ?? null})
      or (${where.invoiceId ?? null}::text is not null and stripe_invoice_id = ${where.invoiceId ?? null}))
    returning id, email, product`;
  for (const r of rows) await logEvent('licence_revoked', { id: r.id, category }, { actor: 'stripe' });
  return rows.length;
}

const ERRORS = {
  not_found: { status: 404, message: 'That licence key was not found.' },
  expired: { status: 400, message: 'This licence has ended.' },
  revoked: { status: 400, message: 'This licence has been revoked.' },
  seat_limit: { status: 400, message: `This licence is already in use on ${LICENCE_DEVICES} computers.` },
  invalid_request: { status: 400, message: 'The request was not valid.' },
} as const;

export function licenceFail(error: keyof typeof ERRORS, buyUrl?: string): ApiResult {
  const e = ERRORS[error];
  return { status: e.status, body: { error, message: e.message, ...(buyUrl ? { buy_url: buyUrl } : {}) } };
}

export const buyUrlFor = (product: string) => `${SITE_URL}/${product === 'motiv-brain' ? 'motiv/brain' : product}`;

/** Check in: register the device (up to LICENCE_DEVICES) and return a fresh signed lease. */
export async function checkIn(product: string, key: string, deviceId: unknown, info: { name?: unknown; platform?: unknown }, now = Date.now()): Promise<ApiResult> {
  if (!validDeviceId(deviceId)) return licenceFail('invalid_request');
  const [l] = await db()<ProductLicence[]>`
    select id, product, key_last4, email, account_id, kind, source, status, expires_at from product_licences
    where key_hash = ${keyHash(key)} and product = ${product}`;
  if (!l) return licenceFail('not_found');
  const problem = licenceProblem(l, now);
  if (problem) return licenceFail(problem, buyUrlFor(product));
  // Load the signing key first, so a server without one never uses up a computer slot
  const { key: pk, kid } = signingKey();
  const name = typeof info.name === 'string' ? info.name.slice(0, 100) : null;
  const platform = typeof info.platform === 'string' ? info.platform.slice(0, 40) : null;
  // The licence row is locked so concurrent check-ins can't exceed LICENCE_DEVICES
  const added = await db().begin(async (tx) => {
    await tx`select id from product_licences where id = ${l.id} for update`;
    return tx`
      insert into product_licence_devices (licence_id, device_id, name, platform)
      select ${l.id}, ${deviceId}, ${name}, ${platform}
      where exists (select 1 from product_licence_devices where licence_id = ${l.id} and device_id = ${deviceId})
         or (select count(*) from product_licence_devices where licence_id = ${l.id}) < ${LICENCE_DEVICES}
      on conflict (licence_id, device_id) do update set last_seen = now(), name = coalesce(excluded.name, product_licence_devices.name)
      returning device_id`;
  });
  if (!added.length) return licenceFail('seat_limit');
  const lease = signProductLease(pk, kid, {
    v: 1,
    product,
    lease_id: randomUUID(),
    key,
    device: deviceId,
    kind: l.kind,
    issued_at: iso(now),
    lease_expires: leaseEnd(l, now),
    server_time: iso(now),
    perpetual: l.kind === 'lifetime',
  });
  return { status: 200, body: { lease, kind: l.kind, expires_at: l.expires_at ? iso(l.expires_at) : null } };
}

/**
 * Email a new key; a failure is logged, not thrown, because the key can't be shown again (#125).
 * Returns false so the caller can say so; the admin sends a new key from /admin/launch.
 */
export async function deliverLicence(to: string, productName: string, key: string, kind: 'beta' | 'lifetime', product: string, actor: string): Promise<boolean> {
  try {
    await licenceEmail(to, productName, key, kind);
    return true;
  } catch (e) {
    console.error('licence email failed', e);
    await logEvent('licence_email_failed', { product, kind }, { actor }).catch(() => {});
    return false;
  }
}

export async function licenceEmail(to: string, productName: string, key: string, kind: 'beta' | 'lifetime', replaced = false) {
  const intro = replaced
    ? `Here is your new ${productName} licence key. Your old key no longer works; enter this one on each computer:`
    : kind === 'beta'
      ? `You're in the ${productName} beta. Here is your beta licence key for the command-line version:`
      : `Thank you. Here is your ${productName} lifetime licence key:`;
  await sendEmail(
    to,
    replaced ? `Your new ${productName} licence key` : kind === 'beta' ? `Your ${productName} beta licence` : `Your ${productName} licence`,
    `${intro}

${key}

Keep this email: we don't store your key and can't show it again. If you lose it, ask us for a new one.
It activates ${productName} on up to ${LICENCE_DEVICES} computers.

Emruz`,
    { kind: 'licence' },
  );
}

/** A beta licence bought at the beta price: same key, now lifetime. The key isn't stored, so it isn't repeated. */
export async function licenceUpgradedEmail(to: string, productName: string, last4: string | null) {
  await sendEmail(
    to,
    `Your ${productName} licence is now lifetime`,
    `Thank you. Your ${productName} beta licence${last4 ? ` (key ending ${last4})` : ''} is now a lifetime licence. Keep using the same key; there's nothing to change on your computers.

Emruz`,
    { kind: 'licence' },
  );
}
