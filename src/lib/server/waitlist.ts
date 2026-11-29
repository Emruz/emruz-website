import 'server-only';
import { randomBytes } from 'node:crypto';
import { SITE_URL } from './config';
import { db } from './db';
import { sendEmail } from './email';

/** Products that take waitlist sign-ups, and the name used in emails and pages (#113). */
export const WAITLIST_PRODUCTS = { 'motiv-brain': 'Motiv Brain' } as const;
export type WaitlistProduct = keyof typeof WAITLIST_PRODUCTS;

export const isWaitlistProduct = (p: string): p is WaitlistProduct => Object.hasOwn(WAITLIST_PRODUCTS, p);

/** Start (or restart) a double opt-in sign-up and send the confirmation email. */
export async function joinWaitlist(product: WaitlistProduct, email: string) {
  const name = WAITLIST_PRODUCTS[product];
  const token = randomBytes(24).toString('base64url');
  const [row] = await db()<{ token: string; confirmed_at: Date | null; left_at: Date | null }[]>`
    insert into waitlist (product, email, token) values (${product}, ${email}, ${token})
    on conflict (product, email) do update set email = excluded.email
    returning token, confirmed_at, left_at`;
  if (row.confirmed_at && !row.left_at) return; // already on the list
  await sendEmail(
    email,
    `Confirm your place on the ${name} list`,
    `Please confirm that you want one email from Emruz when ${name} is available:

${SITE_URL}/waitlist/confirm?token=${row.token}

If you did not ask for this, ignore this email and you will not hear from us.
To leave the list later: ${SITE_URL}/waitlist/leave?token=${row.token}

Emruz`,
  );
}

/** Confirm a sign-up; returns the product name, or null for a bad token. */
export async function confirmWaitlist(token: string): Promise<string | null> {
  const [row] = await db()<{ product: string }[]>`
    update waitlist set confirmed_at = now(), left_at = null where token = ${token} returning product`;
  return row ? (WAITLIST_PRODUCTS[row.product as WaitlistProduct] ?? row.product) : null;
}

export async function leaveWaitlist(token: string): Promise<string | null> {
  const [row] = await db()<{ product: string }[]>`
    update waitlist set left_at = coalesce(left_at, now()) where token = ${token} returning product`;
  return row ? (WAITLIST_PRODUCTS[row.product as WaitlistProduct] ?? row.product) : null;
}
