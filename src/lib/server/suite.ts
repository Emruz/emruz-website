import 'server-only';
import type Stripe from 'stripe';
import { accountForEmail } from './accounts';
import { db, logEvent } from './db';
import { newSubscriptionId } from './lease';
import { entitlementProblem, leaseTerms, type SubscriptionRow } from './licensing';
import { sendMotivProEmail } from './motiv-emails';
import { siteSettings } from './settings';
import { revokeLicence, stripe, type RevocableRow } from './stripe';
import { SUITE_INCLUDES, suiteKitEntitlements, suiteLookupKey, suitePriceProblem, type SuiteCheckoutPlan } from './suite-core';

/** Emruz Suite (#140): Stripe prices, the founder lifetime and the kits it grants. */

const PRICE_TTL_MS = 10 * 60_000;
const priceCache = new Map<SuiteCheckoutPlan, { price: Stripe.Price | null; at: number }>();

async function suitePrice(plan: SuiteCheckoutPlan): Promise<Stripe.Price | null> {
  const hit = priceCache.get(plan);
  if (hit && Date.now() - hit.at < PRICE_TTL_MS) return hit.price;
  const list = await stripe().prices.list({ lookup_keys: [suiteLookupKey(plan)], active: true, limit: 1 });
  const price = list.data[0] ?? null;
  priceCache.set(plan, { price, at: Date.now() });
  return price;
}

/** Stripe price ID for a suite plan, or null when the price is missing or doesn't match the page. */
export async function suitePriceId(plan: SuiteCheckoutPlan): Promise<string | null> {
  const p = await suitePrice(plan);
  if (!p) return null;
  const problem = suitePriceProblem(plan, p);
  if (problem) {
    console.error(`suite price ${suiteLookupKey(plan)}: ${problem}`);
    return null;
  }
  return p.id;
}

type SuiteRow = Pick<SubscriptionRow, 'plan' | 'status' | 'period_end' | 'past_due_since'>;

async function suiteRows(accountId: string): Promise<SuiteRow[]> {
  return db()<SuiteRow[]>`
    select plan, status, period_end, past_due_since from subscriptions where account_id = ${accountId} and edition = 'suite'`;
}

/** Kit entitlements the account's suite subscriptions grant, read fresh on each use. */
export async function suiteKitsFor(accountId: string, now = Date.now()) {
  const rows = await suiteRows(accountId);
  if (!rows.length) return [];
  const terms = await leaseTerms();
  return suiteKitEntitlements(rows.map((r) => ({ plan: r.plan, entitled: !entitlementProblem(r as SubscriptionRow, terms, now) })));
}

/** Whether the account already has a suite that grants a lease, so it isn't sold twice. */
export async function hasLiveSuite(accountId: string): Promise<boolean> {
  return (await suiteKitsFor(accountId)).length > 0;
}

/**
 * The founder lifetime for a paid suite reservation: a lifetime suite subscription, once per reservation
 * (subscriptions.reservation_id is unique). Run again by the launch job when an earlier attempt failed.
 * A refund or lost dispute finds it by payment intent and revokes it like any Motiv lifetime.
 */
export async function grantSuiteLifetime(
  r: { id: string; email: string; account_id: string | null },
  invoiceId: string | null,
  paymentIntent: string | null,
) {
  const accountId = r.account_id ?? (await accountForEmail(r.email));
  const subscriptionId = newSubscriptionId();
  const rows = await db()<{ id: string }[]>`
    insert into subscriptions (subscription_id, account_id, customer_email, plan, status, period_end, seats, edition, reservation_id,
      stripe_payment_intent_id)
    values (${subscriptionId}, ${accountId}, ${r.email.toLowerCase()}, 'lifetime', 'active', null, ${(await siteSettings()).motivDefaultSeats},
      'suite', ${r.id}, ${paymentIntent})
    on conflict (reservation_id) do nothing
    returning id`;
  if (!rows.length) return;
  await logEvent('purchased', { plan: 'lifetime', edition: 'suite', reservation: r.id, invoice: invoiceId }, { subscriptionId: rows[0].id, accountId, actor: 'stripe' });
  try {
    await sendMotivProEmail(
      r.email,
      subscriptionId,
      `Thank you, founder. Your Emruz Suite lifetime is ready: ${SUITE_INCLUDES}. This subscription ID activates Motiv Pro now and Motiv Brain once its app supports it; every kit pack is on your account at emruz.com/kits.`,
    );
  } catch (e) {
    console.error('suite lifetime email failed', e);
    await logEvent('notice_failed', { kind: 'suite_lifetime', error: e instanceof Error ? e.message : String(e) }, { subscriptionId: rows[0].id, actor: 'stripe' });
  }
}

/**
 * Refund or lost dispute on a founder invoice whose suite subscription has no payment intent stored
 * (the lookup failed when it was granted): found through the reservation that invoice charged.
 */
export async function revokeSuiteForInvoice(invoiceId: string, category: 'refund' | 'chargeback'): Promise<number> {
  const rows = await db()<RevocableRow[]>`
    select s.id, s.customer_email, s.plan, s.stripe_subscription_id, s.edition from subscriptions s
    join reservations r on r.id = s.reservation_id
    where r.invoice_id = ${invoiceId} and s.status <> 'revoked'`;
  const note = category === 'refund' ? 'refunded in Stripe' : 'disputed and lost in Stripe';
  for (const row of rows) await revokeLicence(row, category, note, 'stripe');
  return rows.length;
}
