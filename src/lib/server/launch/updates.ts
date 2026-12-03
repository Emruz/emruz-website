import 'server-only';
import { SITE_URL } from '../config';
import { db, logEvent } from '../db';
import { sendEmailBatch } from '../email';
import { waitlistProduct } from '../waitlist';
import type { Audience } from './core';

/**
 * Updates (#114), like Kickstarter updates: written in admin and sent to founders, beta
 * testers and/or the waiting list. Each address gets one copy; people who left the list or
 * cancelled their reservation are left out. Optionally shown on the product page.
 */
export interface ProductUpdate {
  id: string;
  title: string;
  body: string;
  audiences: Audience[];
  is_public: boolean;
  sent_count: number;
  sent_at: Date;
}

/** Everyone an update goes to, one row per address, with a way out that fits their group. */
export async function updateRecipients(product: string, audiences: Audience[]): Promise<{ email: string; footer: string }[]> {
  const out = new Map<string, string>();
  if (audiences.includes('founders')) {
    for (const r of await db()<{ email: string; cancel_token: string }[]>`
      select email, cancel_token from reservations where product = ${product} and status in ('reserved', 'charging', 'payment_due', 'paid')`) {
      out.set(r.email.toLowerCase(), `You're getting this as a founder. Questions: reply to this email.`);
    }
  }
  if (audiences.includes('beta')) {
    for (const r of await db()<{ email: string }[]>`
      select email from product_licences where product = ${product} and source in ('beta', 'beta_offer') and status <> 'revoked'`) {
      if (!out.has(r.email.toLowerCase())) out.set(r.email.toLowerCase(), `You're getting this as a beta tester. Questions: reply to this email.`);
    }
  }
  if (audiences.includes('waitlist')) {
    for (const r of await db()<{ email: string; token: string }[]>`
      select email, token from waitlist where product = ${product} and confirmed_at is not null and left_at is null`) {
      if (!out.has(r.email.toLowerCase())) out.set(r.email.toLowerCase(), `To leave the waiting list: ${SITE_URL}/waitlist/leave?token=${r.token}`);
    }
  }
  return [...out].map(([email, footer]) => ({ email, footer }));
}

export async function sendUpdate(
  product: string,
  u: { title: string; body: string; audiences: Audience[]; isPublic: boolean },
  actor: string,
): Promise<{ sent: number; recipients: number }> {
  const p = await waitlistProduct(product);
  const name = p?.name ?? product;
  const recipients = await updateRecipients(product, u.audiences);
  const sent = await sendEmailBatch(
    recipients.map((r) => ({ to: r.email, subject: `${name} update: ${u.title}`, text: `${u.body}\n\nEmruz\n\n\n${r.footer}` })),
  );
  await db()`insert into product_updates (product, title, body, audiences, is_public, sent_count, sent_by)
    values (${product}, ${u.title}, ${u.body}, ${u.audiences}, ${u.isPublic}, ${sent}, ${actor})`;
  await logEvent('product_update_sent', { product, audiences: u.audiences, sent, recipients: recipients.length }, { actor });
  return { sent, recipients: recipients.length };
}

export async function updates(product: string, publicOnly = false): Promise<ProductUpdate[]> {
  return db()<ProductUpdate[]>`select id, title, body, audiences, is_public, sent_count, sent_at from product_updates
    where product = ${product} and (${!publicOnly} or is_public) order by sent_at desc limit 50`;
}
