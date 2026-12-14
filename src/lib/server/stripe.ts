import 'server-only';
import Stripe from 'stripe';
import { db, logEvent } from './db';
import { SITE_URL, type Plan } from './config';
import { accountForEmail } from './accounts';
import { sendEmail } from './email';
import { sendMotivProEmail } from './motiv-emails';
import { newSubscriptionId } from './lease';
import { REVOKE_LABELS, type RevokeCategory } from './revocation';
import { siteSettings } from './settings';
import { motivLookupKey, priceProblem } from './motiv-prices';
import { securityEvent } from './alerts';
import { motivLifetimeOffer } from './founder';
import { completeHold, refundIfOverPlaces } from './lifetime-holds';
import { renewalLine } from './renewal-core';
import { editionForPrice, editionName, SUITE_INCLUDES, type Edition } from './suite-core';

let client: Stripe | null = null;
export function stripe(): Stripe {
  if (!client) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
    client = new Stripe(key);
  }
  return client;
}

/** The Motiv price for a plan, found by lookup key motiv_<plan> in this Stripe account (#87). */
const PRICE_TTL_MS = 10 * 60_000;
const priceCache = new Map<Plan, { price: Stripe.Price | null; at: number }>();

async function motivPrice(plan: Plan): Promise<Stripe.Price | null> {
  const hit = priceCache.get(plan);
  if (hit && Date.now() - hit.at < PRICE_TTL_MS) return hit.price;
  const list = await stripe().prices.list({ lookup_keys: [motivLookupKey(plan)], active: true, limit: 1 });
  const price = list.data[0] ?? null;
  priceCache.set(plan, { price, at: Date.now() });
  return price;
}

/** Why a plan can't be sold right now, or null when its price is tagged and fits the plan. */
export async function motivPriceProblem(plan: Plan): Promise<string | null> {
  const p = await motivPrice(plan);
  if (!p) return `no active price with lookup key ${motivLookupKey(plan)}`;
  const problem = priceProblem(plan, p);
  return problem ? `${motivLookupKey(plan)}: ${problem}` : null;
}

/** Stripe price ID for a Motiv plan; null turns that checkout off. */
export async function priceId(plan: Plan): Promise<string | null> {
  const p = await motivPrice(plan);
  return p && !priceProblem(plan, p) ? p.id : null;
}

const toDate = (unix: number | null | undefined) => (unix ? new Date(unix * 1000) : null);

/**
 * End of paid access. Current period end lives on the subscription items in
 * current API versions. A subscription canceled immediately keeps its original
 * period end in Stripe, so use ended_at when it is earlier.
 */
function periodEnd(sub: Stripe.Subscription): Date | null {
  const ends = sub.items.data.map((i) => i.current_period_end).filter(Boolean) as number[];
  const end = ends.length ? Math.max(...ends) : null;
  if (sub.ended_at && (!end || sub.ended_at < end)) return toDate(sub.ended_at);
  return toDate(end);
}

function mapStatus(s: Stripe.Subscription.Status): 'active' | 'past_due' | 'canceled' {
  if (s === 'active' || s === 'trialing') return 'active';
  if (s === 'past_due' || s === 'unpaid' || s === 'incomplete') return 'past_due';
  return 'canceled';
}

const id = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null);

async function welcomeEmail(email: string, subscriptionId: string, plan: Plan, edition: Edition = 'pro') {
  const intro = edition === 'suite'
    ? `Thanks for buying Emruz Suite (${plan}): ${SUITE_INCLUDES}. This subscription ID activates Motiv Pro now and Motiv Brain once its app supports it; every kit pack is on your account at emruz.com/kits.`
    : `Thanks for buying Motiv Pro (${plan}).`;
  const renews = plan === 'lifetime' ? '' : ` ${renewalLine(plan === 'monthly' ? 'month' : 'year', SITE_URL)}`;
  try {
    await sendMotivProEmail(email, subscriptionId, intro + renews);
  } catch (e) {
    console.error('welcome email failed', e);
  }
}

// --- webhook handlers ---------------------------------------------------------

export async function onCheckoutCompleted(session: Stripe.Checkout.Session) {
  const product = session.metadata?.product;
  if (product !== 'motiv' && product !== 'suite') return;
  // Emruz Suite (#140) is a Motiv subscription with edition 'suite'; it is sold monthly or yearly only
  const edition: Edition = product === 'suite' ? 'suite' : 'pro';
  const plan = session.metadata!.plan as Plan;
  if (edition === 'suite' && plan === 'lifetime') {
    await logEvent('suite_checkout_refused', { checkout: session.id, reason: 'lifetime is a reservation' }, { actor: 'stripe' });
    return;
  }
  const email = session.customer_details?.email || session.customer_email;
  if (!email) throw new Error(`Checkout ${session.id} has no email`);

  const accountId = session.client_reference_id || (await accountForEmail(email, session.customer_details?.name));
  let status: 'active' | 'past_due' | 'canceled' = 'active';
  let end: Date | null = null;
  const stripeSub = id(session.subscription);
  if (stripeSub) {
    const sub = await stripe().subscriptions.retrieve(stripeSub);
    status = mapStatus(sub.status);
    end = periodEnd(sub);
  }

  // One suite per account: a second one paid from another tab passed the checkout check, so it is
  // cancelled and refunded in full (Ship B security review). A retried webhook finds its own row and skips this.
  if (edition === 'suite' && stripeSub && accountId && !(await checkoutRecorded(session.id))) {
    const { hasLiveSuite } = await import('./suite');
    if (await hasLiveSuite(accountId)) {
      await refundDuplicateSuite(session, stripeSub, email, accountId);
      return;
    }
  }

  const subscriptionId = newSubscriptionId();
  const rows = await db()<{ id: string }[]>`
    insert into subscriptions (subscription_id, account_id, customer_email, plan, status, period_end, seats,
      stripe_customer_id, stripe_subscription_id, stripe_payment_intent_id, stripe_checkout_session, edition)
    values (${subscriptionId}, ${accountId}, ${email.toLowerCase()}, ${plan}, ${status}, ${end}, ${(await siteSettings()).motivDefaultSeats},
      ${id(session.customer)}, ${stripeSub}, ${stripeSub ? null : id(session.payment_intent)}, ${session.id}, ${edition})
    on conflict (stripe_checkout_session) do nothing
    returning id`;
  // A retried lifetime webhook (the first attempt failed after the insert) still runs the hold and refund step;
  // completeHold and the refund are idempotent (Ship A review, logic-A1)
  if (!rows.length && plan !== 'lifetime') return; // already handled
  if (rows.length) await logEvent('purchased', { plan, edition, checkout: session.id }, { subscriptionId: rows[0].id, accountId, actor: 'stripe' });
  if (plan === 'lifetime') {
    // A place was held while checkout was open (#125); a late payment past the places is refunded
    const hold = await completeHold(session.id);
    const offer = await motivLifetimeOffer().catch(() => null);
    if (offer && (await refundIfOverPlaces(session, hold, offer.sold, offer.places, 'Motiv Pro lifetime'))) return;
    if (offer && offer.sold > offer.places) void securityEvent('motiv_lifetime_over_cap', { sold: offer.sold, places: offer.places });
  }
  await welcomeEmail(email, subscriptionId, plan, edition);
}

async function checkoutRecorded(checkoutSession: string): Promise<boolean> {
  return (await db()`select 1 from subscriptions where stripe_checkout_session = ${checkoutSession} limit 1`).length > 0;
}

/** Cancel a second Emruz Suite subscription and refund its first payment (Ship B security review). */
async function refundDuplicateSuite(session: Stripe.Checkout.Session, stripeSub: string, email: string, accountId: string) {
  await stripe().subscriptions.cancel(stripeSub).catch((e: { code?: string }) => {
    // Already cancelled by an earlier attempt of this webhook
    if (e?.code !== 'resource_missing' && !/canceled/i.test(String((e as Error)?.message))) throw e;
  });
  const invoice = id(session.invoice);
  const payments = invoice ? await stripe().invoicePayments.list({ invoice, limit: 1 }) : null;
  const paymentIntent = id(payments?.data[0]?.payment?.payment_intent);
  if (paymentIntent) await stripe().refunds.create({ payment_intent: paymentIntent }, { idempotencyKey: `suite-duplicate-${session.id}` });
  await logEvent('suite_duplicate_refunded', { checkout: session.id, subscription: stripeSub, refunded: !!paymentIntent }, { accountId, actor: 'stripe' });
  // No payment found (a 100% promotion code, or the lookup failed): nothing to refund automatically
  if (!paymentIntent) console.error(`suite duplicate ${session.id}: no payment to refund; check it in Stripe`);
  await sendEmail(
    email,
    'Your second Emruz Suite payment is refunded',
    'Your account already has Emruz Suite, so we cancelled the second subscription and refunded its payment in full. Nothing changes on the one you have.\n\nEmruz',
    { kind: 'purchase' },
  ).catch((e) => console.error('suite duplicate refund email failed', e));
}

export async function onSubscriptionChanged(sub: Stripe.Subscription) {
  const status = mapStatus(sub.status);
  // A plan switch in the Customer Portal between a Motiv Pro and an Emruz Suite price moves the edition with it (#140),
  // so a suite switched to a Motiv Pro price stops granting Brain and the kits
  const edition = editionForPrice(sub.items.data[0]?.price?.lookup_key);
  await db()`
    update subscriptions set
      edition = coalesce(${edition}, edition),
      status = case when status = 'revoked' then status else ${status} end,
      period_end = ${periodEnd(sub)},
      cancel_at_period_end = ${sub.cancel_at_period_end},
      past_due_since = case when ${status} = 'past_due' then coalesce(past_due_since, now()) else null end
    where stripe_subscription_id = ${sub.id}`;
}

export async function onInvoicePaid(inv: Stripe.Invoice) {
  const subId = id(inv.parent?.subscription_details?.subscription);
  if (!subId) return;
  await onSubscriptionChanged(await stripe().subscriptions.retrieve(subId));
}

export async function onInvoiceFailed(inv: Stripe.Invoice) {
  const subId = id(inv.parent?.subscription_details?.subscription);
  if (!subId) return;
  await db()`
    update subscriptions set status = 'past_due', past_due_since = coalesce(past_due_since, now())
    where stripe_subscription_id = ${subId} and status = 'active'`;
}

// --- revocation -----------------------------------------------------------------

export interface RevocableRow {
  id: string;
  customer_email: string;
  plan: Plan;
  stripe_subscription_id: string | null;
  /** Missing on older callers; treated as Motiv Pro. */
  edition?: Edition;
}

/** Stop billing for a subscription. Throws if Stripe refuses, so the caller leaves the licence unchanged. */
async function cancelStripeSubscription(stripeSubId: string) {
  const sub = await stripe().subscriptions.retrieve(stripeSubId);
  if (sub.status === 'canceled') return;
  await stripe().subscriptions.cancel(stripeSubId);
}

const REVOKED_TEXT: Record<RevokeCategory, (name: string) => string> = {
  refund: (n) => `Your ${n} has ended because your payment was refunded.`,
  chargeback: (n) => `Your ${n} has ended because your payment was reversed.`,
  eula_misuse: (n) => `Your ${n} has been ended for breach of the Motiv licence agreement (EULA). No refund is due.`,
  admin_error: (n) => `Your ${n} has been ended. If you think this is a mistake, reply to this email.`,
};

async function revokedEmail(row: RevocableRow, category: RevokeCategory) {
  const billing = row.plan === 'lifetime' ? '' : '\n\nYour subscription has been cancelled, so you will not be charged again.';
  const name = editionName(row.edition ?? 'pro');
  const also = row.edition === 'suite' ? `\n\nThis ends Motiv Pro, Motiv Brain and the kits included with it.` : '';
  try {
    // nosemgrep: javascript.lang.security.audit.unsafe-dynamic-method category is a RevokeCategory: fixed literals from the webhook and refund paths, and the admin form checks it with isRevokeCategory
    await sendEmail(row.customer_email, `Your ${name} has ended`, `${REVOKED_TEXT[category](name)}${also}${billing}\n\nEmruz`);
  } catch (e) {
    // The licence is already revoked; record the failed notice so it is not missed
    console.error('revoke email failed', e);
    await logEvent('notice_failed', { kind: 'revoked', error: e instanceof Error ? e.message : String(e) }, { subscriptionId: row.id, actor: 'system' });
  }
}

/**
 * Revoke a licence. Cancels its Stripe subscription first, so no more charges are made.
 * If Stripe refuses the cancellation, this throws and the licence is not revoked.
 */
export async function revokeLicence(row: RevocableRow, category: RevokeCategory, note: string, actor: string) {
  if (row.stripe_subscription_id) await cancelStripeSubscription(row.stripe_subscription_id);
  const reason = note ? `${REVOKE_LABELS[category]}: ${note}` : REVOKE_LABELS[category];
  await db()`
    update subscriptions set status = 'revoked', revoked_at = now(), revoke_reason = ${reason}, revoke_category = ${category}
    where id = ${row.id}`;
  await logEvent('revoked', { category, reason }, { subscriptionId: row.id, actor });
  await revokedEmail(row, category);
}

/**
 * A refund or lost dispute on a charge: find the licence it paid for and revoke it.
 * `other` handles purchases outside Motiv (Emruz kits, #68) and returns how many it ended.
 */
export async function revokeForCharge(
  chargeId: string,
  category: 'refund' | 'chargeback',
  other?: (paymentIntent: string | null, subscriptionId: string | null) => Promise<number>,
) {
  const charge = await stripe().charges.retrieve(chargeId);
  const paymentIntent = id(charge.payment_intent);
  let rows: RevocableRow[] = [];
  let subId: string | null = null;
  if (paymentIntent) {
    // Lifetime purchases store the payment intent on the subscription row
    rows = await db()<RevocableRow[]>`
      select id, customer_email, plan, stripe_subscription_id, edition from subscriptions
      where stripe_payment_intent_id = ${paymentIntent} and status <> 'revoked'`;
    if (!rows.length) {
      // Subscription charges: the payment belongs to an invoice, and the invoice names the subscription
      const payments = await stripe().invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: paymentIntent }, limit: 1 });
      const invoiceId = id(payments.data[0]?.invoice);
      if (invoiceId) {
        const invoice = await stripe().invoices.retrieve(invoiceId);
        subId = id(invoice.parent?.subscription_details?.subscription);
        if (subId) {
          rows = await db()<RevocableRow[]>`
            select id, customer_email, plan, stripe_subscription_id, edition from subscriptions
            where stripe_subscription_id = ${subId} and status <> 'revoked'`;
        }
      }
    }
  }
  if (!rows.length) {
    if (other && (await other(paymentIntent, subId)) > 0) return;
    await logEvent('payment_reversed_review', { charge: chargeId, category }, { actor: 'stripe' });
    return;
  }
  const note = category === 'refund' ? 'refunded in Stripe' : 'disputed and lost in Stripe';
  for (const row of rows) await revokeLicence(row, category, note, 'stripe');
}
