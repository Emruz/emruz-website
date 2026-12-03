import 'server-only';
import { randomUUID } from 'node:crypto';
import { SITE_URL } from '../config';
import { db, logEvent } from '../db';
import { sendEmail } from '../email';
import { signingKey } from '../lease';
import type { ApiResult } from '../licensing';
import {
  iso, leaseEnd, LICENCE_DEVICES, licenceProblem, newLicenceKey, signProductLease, validDeviceId, type LicenceRow,
} from './core';

/**
 * Licences for products other than Motiv Pro (#114): the Motiv Brain command-line beta and
 * lifetime licences. Leases are signed with the Motiv licence key but carry their own prefix
 * (BRAIN1), and the signature covers it, so Motiv never accepts them.
 */
export interface ProductLicence extends LicenceRow {
  id: string;
  product: string;
  licence_key: string;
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

/** Create a licence and return its key. A checkout session or reservation already turned into a licence returns that one. */
export async function createLicence(l: NewLicence, actor: string): Promise<{ key: string; created: boolean }> {
  if (l.reservationId) {
    const [had] = await db()<{ licence_key: string }[]>`select licence_key from product_licences where reservation_id = ${l.reservationId}`;
    if (had) return { key: had.licence_key, created: false };
  }
  const key = newLicenceKey(l.product);
  const rows = await db()<{ licence_key: string }[]>`
    insert into product_licences (product, licence_key, email, account_id, kind, source, expires_at, reservation_id,
      stripe_payment_intent_id, stripe_invoice_id, checkout_session)
    values (${l.product}, ${key}, ${l.email.toLowerCase()}, ${l.accountId}, ${l.kind}, ${l.source}, ${l.expiresAt ?? null},
      ${l.reservationId ?? null}, ${l.paymentIntent ?? null}, ${l.invoiceId ?? null}, ${l.checkoutSession ?? null})
    on conflict (checkout_session) do nothing
    returning licence_key`;
  if (!rows.length) {
    const [had] = await db()<{ licence_key: string }[]>`select licence_key from product_licences where checkout_session = ${l.checkoutSession ?? null}`;
    return { key: had.licence_key, created: false };
  }
  await logEvent('licence_created', { product: l.product, kind: l.kind, source: l.source }, { accountId: l.accountId, actor });
  return { key, created: true };
}

/** Turn a beta licence into a lifetime one, keeping its key. */
export async function upgradeBetaLicence(id: string, paymentIntent: string | null, checkoutSession: string, actor: string) {
  await db()`update product_licences set kind = 'lifetime', source = 'beta_offer', status = 'active', expires_at = null,
    stripe_payment_intent_id = ${paymentIntent}, checkout_session = ${checkoutSession}, updated_at = now() where id = ${id}`;
  await logEvent('licence_upgraded', { id }, { actor });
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
    select id, product, licence_key, email, account_id, kind, source, status, expires_at from product_licences
    where licence_key = ${key} and product = ${product}`;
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
    key: l.licence_key,
    device: deviceId,
    kind: l.kind,
    issued_at: iso(now),
    lease_expires: leaseEnd(l, now),
    server_time: iso(now),
    perpetual: l.kind === 'lifetime',
  });
  return { status: 200, body: { lease, kind: l.kind, expires_at: l.expires_at ? iso(l.expires_at) : null } };
}

export async function licenceEmail(to: string, productName: string, key: string, kind: 'beta' | 'lifetime') {
  const intro =
    kind === 'beta'
      ? `You're in the ${productName} beta. Here is your beta licence key for the command-line version:`
      : `Thank you. Here is your ${productName} lifetime licence key:`;
  await sendEmail(
    to,
    kind === 'beta' ? `Your ${productName} beta licence` : `Your ${productName} licence`,
    `${intro}

${key}

Keep this email. You'll need the key to activate ${productName} on up to ${LICENCE_DEVICES} computers.

Emruz`,
  );
}
