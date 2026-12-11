import 'server-only';
import type Stripe from 'stripe';
import { accountForEmail } from '../accounts';
import { SITE_URL } from '../config';
import { db, logEvent } from '../db';
import { sendEmail } from '../email';
import { siteSettings } from '../settings';
import { stripe } from '../stripe';
import { waitlistProduct } from '../waitlist';
import { betaWindowEnd } from './core';
import { createLicence, deliverLicence, licenceUpgradedEmail, upgradeBetaLicence } from './licences';
import { betaFounderTerms, betaOfferStatus, getOffer } from './offer';
import { attachHold, completeHold, dropHold, holdPlace, holdText, refundIfOverPlaces, type Query } from '../lifetime-holds';

/**
 * The command-line beta (#114): people tick "beta test" on the waiting-list form, the owner
 * approves up to the product's beta places, and each approved tester gets a beta licence by
 * email. At release, testers can keep it as a lifetime licence at the beta price for
 * beta_window_days; after that the beta licence stops working.
 */
export interface Applicant {
  id: string;
  email: string;
  created_at: Date;
  confirmed_at: Date | null;
  source: string | null;
  ai_tools: string | null;
  beta_use: string | null;
  beta_status: 'applied' | 'approved' | 'declined';
  beta_decided_at: Date | null;
  last_seen: Date | null;
  licence_kind: string | null;
}

export async function applicants(product: string): Promise<Applicant[]> {
  return db()<Applicant[]>`
    select w.id, w.email, w.created_at, w.confirmed_at, w.source, w.ai_tools, w.beta_use, w.beta_status, w.beta_decided_at,
      (select max(d.last_seen) from product_licences l join product_licence_devices d on d.licence_id = l.id
        where l.product = w.product and lower(l.email) = lower(w.email)) as last_seen,
      (select l.kind from product_licences l where l.product = w.product and lower(l.email) = lower(w.email) and l.source in ('beta', 'beta_offer')
        order by l.created_at desc limit 1) as licence_kind
    from waitlist w where w.product = ${product} and w.beta_status is not null and w.left_at is null
    order by case w.beta_status when 'applied' then 0 when 'approved' then 1 else 2 end, w.created_at`;
}

export async function approvedCount(product: string): Promise<number> {
  const [r] = await db()<{ n: number }[]>`select count(*)::int as n from waitlist where product = ${product} and beta_status = 'approved'`;
  return r.n;
}

/** Approve one applicant: within the product's beta places, confirmed email only. Sends the licence. */
export async function approveApplicant(product: string, waitlistId: string, actor: string): Promise<string | null> {
  const p = await waitlistProduct(product);
  if (!p?.beta_places) return 'This product has no beta places.';
  const o = await getOffer(product);
  const expires = o?.charge_at ? betaWindowEnd(o.charge_at, o.beta_window_days) : null;
  const res = await db().begin(async (tx) => {
    await tx`select 1 from waitlist_products where key = ${product} for update`;
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from waitlist where product = ${product} and beta_status = 'approved'`;
    if (n >= p.beta_places!) return { error: `All ${p.beta_places} beta places are taken.` };
    const [w] = await tx<{ email: string }[]>`
      update waitlist set beta_status = 'approved', beta_decided_at = now(), beta_decided_by = ${actor}
      where id = ${waitlistId} and product = ${product} and beta_status = 'applied' and confirmed_at is not null and left_at is null
      returning email`;
    if (!w) return { error: 'That applicant is not waiting for a decision, or has not confirmed their email.' };
    return { email: w.email };
  });
  if ('error' in res) return res.error!;
  const accountId = await accountForEmail(res.email);
  const { key } = await createLicence({ product, email: res.email, accountId, kind: 'beta', source: 'beta', expiresAt: expires }, actor);
  // The key exists only in this email: if it fails, say so, and the admin sends a new key (#125, edge-1)
  if (key && !(await deliverLicence(res.email, p.name, key, 'beta', product, actor))) {
    return `Approved, but the license email to ${res.email} failed. Use New key on their license to send one.`;
  }
  return null;
}

export async function declineApplicant(product: string, waitlistId: string, actor: string): Promise<string | null> {
  const [w] = await db()`update waitlist set beta_status = 'declined', beta_decided_at = now(), beta_decided_by = ${actor}
    where id = ${waitlistId} and product = ${product} and beta_status = 'applied' returning id`;
  if (!w) return 'That applicant is not waiting for a decision.';
  await logEvent('beta_declined', { product }, { actor });
  return null;
}

export type BetaBuy = { ok: true; url: string } | { ok: false; reason: 'not_tester' | 'not_open' | 'no_price' | 'held' };

/** Beta tester lifetimes sold, with the given query function (also used under the checkout hold lock, #125). */
export async function betaLifetimesSold(sql: Query, product: string): Promise<number> {
  const [r] = await sql<{ n: number }[]>`select count(*)::int as n from product_licences where product = ${product} and source = 'beta_offer'`;
  return r.n;
}

/** A beta tester keeps the product: Checkout for the beta lifetime price, open from release for beta_window_days. */
export async function startBetaPurchase(product: string, account: { id: string; email: string }, now = Date.now()): Promise<BetaBuy> {
  const o = await getOffer(product);
  // Founder offer (#138): also stops at its places or after its last day
  if (!o?.beta_key || !(await betaOfferStatus(o, now)).open) return { ok: false, reason: 'not_open' };
  const [l] = await db()<{ id: string }[]>`
    select l.id from product_licences l where l.product = ${product} and l.kind = 'beta' and l.status = 'active'
      and (l.account_id = ${account.id} or lower(l.email) = ${account.email.toLowerCase()})`;
  if (!l) return { ok: false, reason: 'not_tester' };
  const list = await stripe().prices.list({ lookup_keys: [o.beta_key], active: true, limit: 1 });
  const price = list.data[0];
  if (!price || price.type !== 'one_time') return { ok: false, reason: 'no_price' };
  // A place is held for 9 minutes while the tester pays (#125, sens-4)
  const hold = await holdPlace('brain_beta', (await betaFounderTerms(product)).places, (sql) => betaLifetimesSold(sql, product));
  if (!hold) return { ok: false, reason: 'held' };
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    // Cards only (#125, logic-3): a delayed method would confirm after checkout, outside the beta window
    allowed_payment_method_types: ['card'],
    line_items: [{ price: price.id, quantity: 1 }],
    automatic_tax: { enabled: (await siteSettings()).stripeAutomaticTax },
    billing_address_collection: 'auto',
    customer_creation: 'always',
    client_reference_id: account.id,
    customer_email: account.email,
    metadata: { product, kind: 'beta_offer', licence: l.id },
    payment_intent_data: { metadata: { product, kind: 'beta_offer', licence: l.id } },
    success_url: `${SITE_URL}/reserve/thanks?product=${product}&beta=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${SITE_URL}/reserve/beta?product=${product}`,
    // Stripe keeps a session at least 30 minutes; the hold job closes it when the 9-minute hold ends
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    custom_text: { submit: { message: holdText(hold.until) } },
  }).catch(async (e) => {
    await dropHold(hold.id).catch(() => {});
    throw e;
  });
  await attachHold(hold.id, session.id);
  return { ok: true, url: session.url! };
}

const sid = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null);

/**
 * checkout.session.completed (or async_payment_succeeded) for the beta offer: the beta licence becomes
 * lifetime, same key. A second payment for a licence that is already lifetime is refunded (#125, logic-5).
 */
export async function onBetaCheckout(session: Stripe.Checkout.Session) {
  const id = session.metadata?.licence;
  const product = session.metadata?.product;
  if (!id || !product || session.payment_status !== 'paid') return;
  const [l] = await db()<{ email: string; key_last4: string | null; kind: string; checkout_session: string | null }[]>`
    select email, key_last4, kind, checkout_session from product_licences where id = ${id} and product = ${product}`;
  if (!l || l.checkout_session === session.id) return;
  const name = (await waitlistProduct(product))?.name ?? product;
  const paymentIntent = sid(session.payment_intent);
  // A place was held while checkout was open (#125); a late payment past the places is refunded, not applied
  const hold = await completeHold(session.id);
  if (hold === 'late') {
    const sold = await betaLifetimesSold(db(), product);
    if (await refundIfOverPlaces(session, hold, sold + 1, (await betaFounderTerms(product)).places, `${name} beta tester lifetime`)) return;
  }
  if (l.kind === 'lifetime' || !(await upgradeBetaLicence(id, paymentIntent, session.id, 'stripe'))) {
    if (paymentIntent) await stripe().refunds.create({ payment_intent: paymentIntent }, { idempotencyKey: `beta-offer-repeat-${session.id}` });
    await logEvent('beta_offer_repeat_refunded', { product, licence: id }, { actor: 'stripe' });
    await sendEmail(l.email, `Your second ${name} payment is refunded`, `Your ${name} license was already lifetime, so we refunded the second payment in full. Nothing changes on your computers.\n\nEmruz`, { kind: 'purchase' }).catch((e) =>
      console.error('beta repeat refund email failed', e),
    );
    return;
  }
  await licenceUpgradedEmail(l.email, name, l.key_last4).catch((e) => console.error('licence upgraded email failed', e));
}
