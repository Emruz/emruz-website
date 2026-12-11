import 'server-only';
import { db, logEvent } from '../db';
import { sendEmailBatch } from '../email';
import { leaveLink, waitlistProduct } from '../waitlist';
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

/**
 * Everyone an update goes to, one row per address, with a way out that fits their group. Anyone with a
 * delete or opt-out privacy request (confirmed, not rejected) is left out of every group (#125, logic-7):
 * their reservation or licence record may be kept, but they get no more updates.
 */
export async function updateRecipients(product: string, audiences: Audience[]): Promise<{ email: string; footer: string }[]> {
  const out = new Map<string, string>();
  const optedOut = new Set(
    (
      await db()<{ email: string }[]>`select distinct lower(email) as email from privacy_requests
        where kind in ('delete', 'opt_out') and status in ('open', 'in_progress', 'completed')`
    ).map((r) => r.email),
  );
  if (audiences.includes('founders')) {
    for (const r of await db()<{ email: string }[]>`
      select email from reservations where product = ${product} and status in ('reserved', 'charging', 'payment_due', 'paid')`) {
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
    for (const r of await db()<{ id: string; email: string }[]>`
      select id, email from waitlist where product = ${product} and confirmed_at is not null and left_at is null`) {
      if (!out.has(r.email.toLowerCase())) out.set(r.email.toLowerCase(), `To leave the waiting list: ${leaveLink(r.id)}`);
    }
  }
  return [...out].filter(([email]) => !optedOut.has(email)).map(([email, footer]) => ({ email, footer }));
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
