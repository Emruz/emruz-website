import 'server-only';
import type Stripe from 'stripe';
import { accountForEmail } from '../accounts';
import { SITE_URL } from '../config';
import { markLaunch } from './flag';
import { dropPublic, OFFERS } from '../public-names';
import { securityEvent } from '../alerts';
import { db, logEvent, rateLimit } from '../db';
import { sendEmail, sendEmailBatch } from '../email';
import { siteSettings } from '../settings';
import { stripe } from '../stripe';
import { waitlistProduct } from '../waitlist';
import {
  betaOfferOpen, betaReminderDue, betaWindowEnd, canReserve, chargeAtFor, dollars, HOLDS_PLACE, holdExpired, mapLimit, MAX_CHARGE_ATTEMPTS, NOTICE_DAYS,
  offerPhase, PAYMENT_HOLD_DAYS, placesLeft, sendInChunks, type OfferPhase, type OfferRow, type ReserveCheck,
} from './core';
import { founderEnd, founderExpired, founderLeft, founderOpen, type FounderOffer, type FounderTerms } from '../founder-core';
import { createLicence, deliverLicence, revokeLicences } from './licences';
import { checkLink, signedLink } from './links';
import { grantSuiteLifetime, revokeSuiteForInvoice } from '../suite';
import { SUITE_PRODUCT } from '../suite-core';

/**
 * The founder's offer (#114): a lifetime licence reserved now with a card saved in Stripe
 * (Checkout in setup mode) and charged automatically when the product is released.
 * Closing the offer in admin sends the launch announcement; NOTICE_DAYS later every
 * reservation is charged through a Stripe invoice (sales tax and receipt included).
 */
export interface Offer extends OfferRow {
  product: string;
  founder_key: string;
  founder_cents: number;
  regular_monthly: number | null;
  regular_annual: number | null;
  regular_lifetime: number | null;
  beta_key: string | null;
  beta_cents: number | null;
  beta_window_days: number;
  closed_by: string | null;
  launch_sent_at: Date | null;
  beta_reminded_at: Date | null;
  announce_subject: string | null;
  announce_body: string | null;
}

export interface OfferView {
  offer: Offer;
  name: string;
  phase: OfferPhase;
  /** Founder places and last day, from site settings (#138). */
  terms: FounderTerms;
  /** The last day has passed. */
  expired: boolean;
  taken: number;
  left: number;
}

/** Site settings key for a launch product's founder terms. */
const FOUNDER_KEY: Record<string, FounderOffer> = { 'motiv-brain': 'brain', [SUITE_PRODUCT]: 'suite' };

/** The product page a launch product's reservation returns to. */
export const productPath = (product: string) => (product === 'motiv-brain' ? '/motiv/brain' : product === SUITE_PRODUCT ? '/suite' : '/');
/** Settings key for a launch product's beta tester lifetime (#138). */
const BETA_FOUNDER_KEY: Record<string, FounderOffer> = { 'motiv-brain': 'brain_beta' };

/** Beta tester lifetime places and last day for a launch product (#138). */
export async function betaFounderTerms(product: string): Promise<FounderTerms> {
  const key = BETA_FOUNDER_KEY[product];
  if (!key) throw new Error(`No beta founder settings for ${product}`);
  return (await siteSettings()).founder[key];
}

/** Founder places and last day for a launch product (#138). */
export async function founderTerms(product: string): Promise<FounderTerms> {
  const key = FOUNDER_KEY[product];
  if (!key) throw new Error(`No founder settings for ${product}`);
  return (await siteSettings()).founder[key];
}

const HOLDING = [...HOLDS_PLACE] as string[];

export async function getOffer(product: string): Promise<Offer | null> {
  const [o] = await db()<Offer[]>`select * from product_offers where product = ${product}`;
  return o ?? null;
}

export async function takenPlaces(product: string): Promise<number> {
  const [r] = await db()<{ n: number }[]>`select count(*)::int as n from reservations where product = ${product} and status = any(${HOLDING})`;
  return r.n;
}

export interface BetaOfferStatus extends FounderTerms {
  /** On sale now: released, inside the beta window, places left and before the last day. */
  open: boolean;
  sold: number;
  left: number;
  /** Last moment to buy: the end of the beta window or of the last day, whichever is first. */
  ends: Date | null;
}

/**
 * The beta tester lifetime is a founder offer too (#138). Sold counts every beta licence upgraded
 * through Stripe, refunded or not, so refunds never reopen places.
 */
export async function betaOfferStatus(o: Offer, now = Date.now()): Promise<BetaOfferStatus> {
  const terms = await betaFounderTerms(o.product);
  const [r] = await db()<{ n: number }[]>`select count(*)::int as n from product_licences where product = ${o.product} and source = 'beta_offer'`;
  const window = o.charge_at ? betaWindowEnd(o.charge_at, o.beta_window_days).getTime() : NaN;
  const last = founderEnd(terms.until);
  const ends = Number.isFinite(window) ? new Date(Number.isFinite(last) ? Math.min(window, last) : window) : null;
  return { ...terms, open: betaOfferOpen(o, now) && founderOpen(terms, r.n, now), sold: r.n, left: founderLeft(terms.places, r.n), ends };
}

export async function offerView(product: string, now = Date.now()): Promise<OfferView | null> {
  const [offer, p] = await Promise.all([getOffer(product), waitlistProduct(product)]);
  if (!offer || !p) return null;
  const [taken, terms] = await Promise.all([takenPlaces(product), founderTerms(product)]);
  return { offer, name: p.name, phase: offerPhase(offer, now), terms, expired: founderExpired(terms.until, now), taken, left: placesLeft(terms.places, taken) };
}

/** Stripe price by lookup key; null if missing or not a one-time USD price. */
async function priceFor(lookupKey: string): Promise<Stripe.Price | null> {
  const list = await stripe().prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  const p = list.data[0];
  return p && p.type === 'one_time' && p.currency === 'usd' ? p : null;
}

export type StartResult = { ok: true; url: string } | (ReserveCheck & { ok: false }) | { ok: false; reason: 'no_price' };

/** Start a reservation: Stripe Checkout in setup mode saves the card. Nothing is charged. */
export async function startReservation(product: string, account: { id: string; email: string } | null): Promise<StartResult> {
  const v = await offerView(product);
  if (!v) return { ok: false, reason: 'not_open' };
  let holds = false;
  if (account) {
    const [r] = await db()`select 1 from reservations where product = ${product} and lower(email) = ${account.email.toLowerCase()}
      and status = any(${HOLDING})`;
    holds = !!r;
  }
  const check = canReserve(v.offer, v.taken, holds, v.terms);
  if (!check.ok) return check;
  if (!(await priceFor(v.offer.founder_key))) return { ok: false, reason: 'no_price' };
  const price = dollars(v.offer.founder_cents);
  const session = await stripe().checkout.sessions.create({
    mode: 'setup',
    currency: 'usd',
    // Cards only: wallets, buy-now-pay-later and bank debits don't suit a charge months later
    allowed_payment_method_types: ['card'],
    customer_creation: 'always',
    billing_address_collection: 'required',
    ...(account ? { client_reference_id: account.id, customer_email: account.email } : {}),
    consent_collection: { terms_of_service: 'required' },
    custom_text: {
      submit: {
        message: `Nothing is charged today. Your card will be charged ${price} plus any sales tax when ${v.name} is released. We email you ${NOTICE_DAYS} days before, and you can cancel at no cost any time before the charge.`,
      },
    },
    metadata: { product, kind: 'reservation' },
    setup_intent_data: { metadata: { product, kind: 'reservation' } },
    success_url: `${SITE_URL}/reserve/thanks?product=${product}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${SITE_URL}${productPath(product)}#founder`,
  });
  return { ok: true, url: session.url! };
}

const sid = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null);

/** Remove a saved card. True when it's gone: detached now, or Stripe says it can't be (already detached or deleted). */
async function detachCard(pm: string | null): Promise<boolean> {
  if (!pm) return true;
  try {
    await stripe().paymentMethods.detach(pm);
    return true;
  } catch (e) {
    console.error('detach payment method failed', e);
    return (e as { type?: string })?.type === 'StripeInvalidRequestError';
  }
}

/** One email after a database change: a failure is logged (email_log too), not thrown, so the change stands and Stripe doesn't retry it (#125). */
async function mailSafely(to: string, subject: string, text: string): Promise<boolean> {
  try {
    await sendEmail(to, subject, text, { kind: 'purchase' });
    return true;
  } catch (e) {
    console.error(`email "${subject}" failed`, e);
    return false;
  }
}

const cancelLink = (reservationId: string) => signedLink('reservation-cancel', reservationId);

/** checkout.session.completed for a reservation (setup mode). Counts the place under a lock so the cap holds. */
export async function onReservationCheckout(session: Stripe.Checkout.Session) {
  const product = session.metadata?.product;
  if (!product) return;
  const email = (session.customer_details?.email || session.customer_email || '').toLowerCase();
  if (!email) throw new Error(`Reservation ${session.id} has no email`);
  const setup = await stripe().setupIntents.retrieve(sid(session.setup_intent)!);
  const pm = sid(setup.payment_method);
  const customer = sid(session.customer) ?? sid(setup.customer);
  if (!pm || !customer) throw new Error(`Reservation ${session.id} has no card or customer`);
  // Make the saved card the customer's default for invoices. In setup mode Checkout keeps the
  // billing address on the card, so copy it to the customer: Stripe Tax needs it at charge time.
  const card = await stripe().paymentMethods.retrieve(pm);
  const a = card.billing_details?.address;
  await stripe().customers.update(customer, {
    invoice_settings: { default_payment_method: pm },
    ...(a?.country
      ? { address: { line1: a.line1 ?? undefined, line2: a.line2 ?? undefined, city: a.city ?? undefined, state: a.state ?? undefined, postal_code: a.postal_code ?? undefined, country: a.country } }
      : {}),
    ...(card.billing_details?.name ? { name: card.billing_details.name } : {}),
  });
  const accountId = session.client_reference_id || (await accountForEmail(email, session.customer_details?.name));
  const p = await waitlistProduct(product);
  const name = p?.name ?? product;

  const terms = await founderTerms(product);
  const outcome = await db().begin(async (tx) => {
    const [o] = await tx<Offer[]>`select * from product_offers where product = ${product} for update`;
    if (!o) return { kind: 'none' as const };
    const [done] = await tx`select 1 from reservations where checkout_session = ${session.id}`;
    if (done) return { kind: 'duplicate' as const };
    // Same email again: only the signed-in owner of the reservation replaces its card. A checkout with
    // someone else's email (signed out, or another account) changes nothing (#125, inj-1).
    const [existing] = await tx<{ id: string; status: string; account_id: string | null; stripe_payment_method_id: string | null }[]>`
      select id, status, account_id, stripe_payment_method_id from reservations
      where product = ${product} and lower(email) = ${email} and status = any(${HOLDING}) order by created_at limit 1 for update`;
    if (existing) {
      const owner = existing.status === 'reserved' && !!existing.account_id && session.client_reference_id === existing.account_id;
      if (!owner) return { kind: 'already' as const };
      await tx`update reservations set stripe_payment_method_id = ${pm}, stripe_customer_id = ${customer}, checkout_session = ${session.id}
        where id = ${existing.id}`;
      return { kind: 'card_updated' as const, oldPm: existing.stripe_payment_method_id, id: existing.id };
    }
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from reservations where product = ${product} and status = any(${HOLDING})`;
    // The last day is judged when checkout started, so a checkout begun on the last day still counts (#138)
    const check = canReserve(o, n, false, terms, session.created * 1000);
    const [row] = await tx<{ id: string }[]>`insert into reservations (product, email, account_id, price_cents, status, checkout_session,
        stripe_customer_id, stripe_payment_method_id)
      values (${product}, ${email}, ${accountId}, ${o.founder_cents}, ${check.ok ? 'reserved' : 'released'}, ${session.id}, ${customer}, ${pm})
      returning id`;
    if (check.ok) return { kind: 'reserved' as const, id: row.id, cents: o.founder_cents };
    // Closed while checking out gets its own message (#125, logic-6)
    return check.reason === 'full' ? { kind: 'full' as const } : { kind: 'closed' as const };
  });

  switch (outcome.kind) {
    case 'reserved':
      await logEvent('reservation_made', { product }, { accountId, actor: 'stripe' });
      await mailSafely(
        email,
        `Your ${name} founder's place is reserved`,
        `You're one of ${name}'s founders. Your place is reserved at ${dollars(outcome.cents)} for a lifetime licence.

Nothing has been charged. When ${name} is ready, we'll email you, and your card will be charged ${NOTICE_DAYS} days later, on release day. The price is locked.

We'll also send you updates as we build.

Emruz

Changed your mind? Cancel at no cost before the charge: ${cancelLink(outcome.id)}`,
      );
      break;
    case 'card_updated':
      await detachCard(outcome.oldPm);
      await mailSafely(email, `Your ${name} reservation card was updated`, `The card for your ${name} founder's reservation has been updated. Nothing has been charged.\n\nEmruz\n\nCancel at no cost before the charge: ${cancelLink(outcome.id)}`);
      break;
    case 'full':
      await detachCard(pm);
      await mailSafely(email, `${name} founder's places are taken`, `Sorry: the last founder's place for ${name} was taken while you were checking out. Your card was not saved and nothing was charged.\n\nYou're welcome to join the waiting list for launch news.\n\nEmruz`);
      break;
    case 'closed':
      await detachCard(pm);
      await mailSafely(email, `${name} founder's offer has closed`, `Sorry: the founder's offer for ${name} closed while you were checking out. Your card was not saved and nothing was charged.\n\nYou're welcome to join the waiting list for launch news.\n\nEmruz`);
      break;
    case 'already':
      await detachCard(pm);
      await mailSafely(email, `Your ${name} founder's place is already reserved`, `A founder's place for ${name} is already reserved with this email address, so nothing changed: this card was not saved and nothing was charged.\n\nIf you want to change the card on your reservation, reply to this email.\n\nEmruz`);
      break;
  }
}

export type CancelResult = { ok: true; name: string } | { ok: false; reason: 'not_found' | 'not_cancellable' };

/** The founder cancels before the charge, from the signed link in their emails: the card is removed from Stripe. */
export async function cancelReservation(id: unknown, sig: unknown): Promise<CancelResult> {
  if (!checkLink('reservation-cancel', id, sig)) return { ok: false, reason: 'not_found' };
  const [r] = await db()<{ id: string; product: string; email: string; stripe_payment_method_id: string | null }[]>`
    update reservations set status = 'cancelled', cancelled_at = now() where id = ${id} and status = 'reserved'
    returning id, product, email, stripe_payment_method_id`;
  if (!r) {
    const [any] = await db()`select 1 from reservations where id = ${id}`;
    return { ok: false, reason: any ? 'not_cancellable' : 'not_found' };
  }
  await detachCard(r.stripe_payment_method_id);
  // A place is free again on the product page (#179)
  await dropPublic(OFFERS);
  const name = (await waitlistProduct(r.product))?.name ?? r.product;
  await logEvent('reservation_cancelled', { product: r.product }, { actor: 'founder' });
  await mailSafely(r.email, `Your ${name} reservation is cancelled`, `Your founder's reservation for ${name} is cancelled. Your card has been removed and nothing was charged.\n\nEmruz`);
  return { ok: true, name };
}

/** A reservation from its signed cancel link, or null. */
export async function reservationByLink(id: unknown, sig: unknown) {
  if (!checkLink('reservation-cancel', id, sig)) return null;
  const [r] = await db()<{ product: string; status: string; price_cents: number }[]>`
    select product, status, price_cents from reservations where id = ${id}`;
  return r ?? null;
}

// ---------- Admin ----------

export async function setOfferOpen(product: string, open: boolean, actor: string): Promise<string | null> {
  const o = await getOffer(product);
  if (!o) return 'No offer for this product.';
  if (offerPhase(o) !== 'off' && offerPhase(o) !== 'open') return 'The offer has been closed or cancelled.';
  await db()`update product_offers set is_open = ${open} where product = ${product}`;
  await logEvent('offer_switched', { product, open }, { actor });
  return null;
}

export const defaultAnnouncement = (name: string, cents: number) => ({
  subject: `${name} is here`,
  body: `The moment you've been waiting for is here: ${name} is ready.

As one of our founders, your lifetime licence is locked in at ${dollars(cents)}. Your card will be charged in ${NOTICE_DAYS} days, on release day, and your licence key arrives by email straight after.

Thank you for believing in ${name} before anyone else.`,
});

export type AnnounceResult = { ok: true; sent: number; failed: number; unsent: number } | { ok: false; error: string };

/**
 * The launch announcement to founders who haven't had it yet, 100 at a time (#125, edge-2). Each
 * reservation is marked when its email goes, and its card is charged only NOTICE_DAYS after that, so
 * nobody is charged without the notice. A failed batch is left unmarked for Resend announcement.
 */
async function sendAnnouncement(o: Offer, name: string): Promise<{ sent: number; failed: number }> {
  const subject = o.announce_subject ?? defaultAnnouncement(name, o.founder_cents).subject;
  const body = o.announce_body ?? defaultAnnouncement(name, o.founder_cents).body;
  return sendInChunks<{ id: string; email: string }>({
    claim: (n) => db()<{ id: string; email: string }[]>`
      update reservations set notice_sent_at = 'infinity' where id in (
        select id from reservations where product = ${o.product} and status = 'reserved'
          and (notice_sent_at is null or notice_sent_at = 'infinity')
        order by created_at limit ${n} for update skip locked)
      returning id, email`,
    unclaim: (ids) => db()`update reservations set notice_sent_at = null where id = any(${ids}) and notice_sent_at = 'infinity'`,
    // Claimed rows carry 'infinity' (never due) until their email has gone; a run cut off mid-batch leaves them
    // 'infinity', so they are sent again and never charged without notice (Ship A review, logic-A6)
    confirm: (ids) => db()`update reservations set notice_sent_at = now() where id = any(${ids}) and notice_sent_at = 'infinity'`,
    mail: (f) => ({
      to: f.email,
      subject,
      text: `${body}\n\nEmruz\n\n\nIf you no longer wish to receive ${name}, you can cancel before the charge: ${cancelLink(f.id)}`,
    }),
    send: sendEmailBatch,
  });
}

/** Founders holding a reservation who haven't had the launch announcement. */
export async function unannounced(product: string): Promise<number> {
  const [r] = await db()<{ n: number }[]>`
    select count(*)::int as n from reservations where product = ${product} and status = 'reserved'
      and (notice_sent_at is null or notice_sent_at = 'infinity')`;
  return r.n;
}

/**
 * Close the offer: the product is ready. Sends the launch announcement to every founder and
 * schedules the charge NOTICE_DAYS later. Beta licences end at the close of the beta offer.
 * There is no postpone; Project cancelled is the only way back.
 */
export async function closeOffer(product: string, subject: string, body: string, actor: string): Promise<AnnounceResult> {
  const o = await getOffer(product);
  if (!o) return { ok: false, error: 'No offer for this product.' };
  if (offerPhase(o) !== 'open' && offerPhase(o) !== 'off') return { ok: false, error: 'The offer is already closed or cancelled.' };
  const now = new Date();
  const chargeAt = chargeAtFor(now);
  const [updated] = await db()<Offer[]>`update product_offers set is_open = false, closed_at = ${now}, closed_by = ${actor}, charge_at = ${chargeAt},
      announce_subject = ${subject}, announce_body = ${body}
    where product = ${product} and closed_at is null and cancelled_at is null returning *`;
  if (!updated) return { ok: false, error: 'The offer is already closed.' };
  await db()`update product_licences set expires_at = ${betaWindowEnd(chargeAt, o.beta_window_days)}, updated_at = now()
    where product = ${product} and kind = 'beta' and status = 'active'`;
  const name = (await waitlistProduct(product))?.name ?? product;
  const { sent, failed } = await sendAnnouncement(updated, name);
  const unsent = await unannounced(product);
  // The launch job starts checking this offer at its charge time (#179)
  await markLaunch(product, chargeAt);
  await logEvent('offer_closed', { product, chargeAt: chargeAt.toISOString(), sent, failed, unsent }, { actor });
  return { ok: true, sent, failed, unsent };
}

/** Resend the announcement to founders whose email failed (#125, edge-2). Their charge waits NOTICE_DAYS from it. */
export async function resendAnnouncement(product: string, actor: string): Promise<AnnounceResult> {
  const o = await getOffer(product);
  if (!o) return { ok: false, error: 'No offer for this product.' };
  const phase = offerPhase(o);
  if (phase !== 'closing' && phase !== 'launched') return { ok: false, error: 'The announcement is sent when the offer closes.' };
  const name = (await waitlistProduct(product))?.name ?? product;
  const { sent, failed } = await sendAnnouncement(o, name);
  const unsent = await unannounced(product);
  await logEvent('offer_announcement_resent', { product, sent, failed, unsent }, { actor });
  return { ok: true, sent, failed, unsent };
}

/** Cancelled reservations whose saved card hasn't been removed yet. */
export async function cardsToRemove(product: string): Promise<number> {
  const [r] = await db()<{ n: number }[]>`
    select count(*)::int as n from reservations where product = ${product} and status = 'project_cancelled' and stripe_payment_method_id is not null`;
  return r.n;
}

export type CancelProjectResult = { ok: true; removed: number; left: number } | { ok: false; error: string };

/**
 * Project cancelled: every reservation is cancelled and every saved card removed. Final. Cards are removed
 * a few at a time within a time budget, each row marked when done (#125, edge-6), so running it again
 * finishes the rest. The cancel only lands before the charge time, in the database (sens-7), so it can't
 * race the charge run.
 */
export async function cancelProject(product: string, actor: string, budgetMs = 6000): Promise<CancelProjectResult> {
  const started = Date.now();
  const o = await getOffer(product);
  if (!o) return { ok: false, error: 'No offer for this product.' };
  const phase = offerPhase(o);
  if (phase === 'launched') return { ok: false, error: 'Charges have already run; refund in Stripe instead.' };
  if (phase === 'cancelled') {
    if (!(await cardsToRemove(product))) return { ok: false, error: 'Already cancelled.' };
  } else {
    const [done] = await db()`update product_offers set is_open = false, cancelled_at = now(), cancelled_by = ${actor}
      where product = ${product} and cancelled_at is null and (charge_at is null or charge_at > now()) returning product`;
    if (!done) return { ok: false, error: 'Charges have started; refund in Stripe instead.' };
    const [{ n }] = await db()<{ n: number }[]>`with c as (
        update reservations set status = 'project_cancelled', cancelled_at = now() where product = ${product} and status = 'reserved' returning 1)
      select count(*)::int as n from c`;
    await logEvent('project_cancelled', { product, reservations: n }, { actor });
  }
  const name = (await waitlistProduct(product))?.name ?? product;
  let removed = 0;
  while (Date.now() - started < budgetMs) {
    const rows = await db()<{ id: string; email: string; stripe_payment_method_id: string }[]>`
      select id, email, stripe_payment_method_id from reservations
      where product = ${product} and status = 'project_cancelled' and stripe_payment_method_id is not null
      order by created_at limit 20`;
    if (!rows.length) break;
    const gone = await mapLimit(rows, 5, (r) => detachCard(r.stripe_payment_method_id));
    const done = rows.filter((_, i) => gone[i]);
    if (!done.length) break; // Stripe is failing: stop, a rerun retries
    await sendEmailBatch(
      done.map((r) => ({
        to: r.email,
        subject: `${name}: your reservation is cancelled`,
        text: `We're sorry: we've decided not to release ${name} as planned, so your founder's reservation is cancelled. Your card has been removed and nothing was charged.\n\nThank you for your support.\n\nEmruz`,
      })),
    ).catch((e) => console.error('project cancelled emails failed', e));
    await db()`update reservations set stripe_payment_method_id = null where id = any(${done.map((r) => r.id)})`;
    removed += done.length;
    if (done.length < rows.length) break;
  }
  const left = await cardsToRemove(product);
  await logEvent('project_cancel_cards_removed', { product, removed, left }, { actor });
  return { ok: true, removed, left };
}

export interface ReservationRow {
  id: string;
  email: string;
  status: string;
  price_cents: number;
  created_at: Date;
  charged_at: Date | null;
  payment_due_since: Date | null;
  notice_sent_at: Date | null;
  charge_attempts: number;
  charge_error: string | null;
}

export async function reservationList(product: string): Promise<ReservationRow[]> {
  return db()<ReservationRow[]>`select id, email, status, price_cents, created_at, charged_at, payment_due_since,
      notice_sent_at, charge_attempts, charge_error
    from reservations where product = ${product} order by created_at`;
}

// ---------- Charging (scheduled) ----------

type LicenceTarget = { id: string; product: string; email: string; account_id: string | null };

/**
 * The founder's lifetime licence for a paid reservation, once (unique per reservation). Also run by the
 * launch job for paid reservations with no licence, so a failure here is retried (#125, edge-1).
 */
async function issueFounderLicence(r: LicenceTarget, invoiceId: string | null) {
  const payments = invoiceId ? await stripe().invoicePayments.list({ invoice: invoiceId, limit: 1 }).catch(() => null) : null;
  const paymentIntent = sid(payments?.data[0]?.payment?.payment_intent);
  // Emruz Suite (#140): a lifetime suite subscription (Motiv Pro and Brain lease, every kit pack), not a licence key
  if (r.product === SUITE_PRODUCT) return grantSuiteLifetime(r, invoiceId, paymentIntent);
  const { key, created } = await createLicence(
    { product: r.product, email: r.email, accountId: r.account_id, kind: 'lifetime', source: 'founder', reservationId: r.id, invoiceId, paymentIntent },
    'stripe',
  );
  if (created && key) await deliverLicence(r.email, (await waitlistProduct(r.product))?.name ?? r.product, key, 'lifetime', r.product, 'stripe');
}

/** Paid: mark the reservation and issue the lifetime licence. A repeat (already paid) still issues a missing licence. */
async function reservationPaid(reservationId: string, invoice: Stripe.Invoice) {
  const [r] = await db()<LicenceTarget[]>`
    update reservations set status = 'paid', charged_at = coalesce(charged_at, now()), payment_due_since = null, charge_error = null
    where id = ${reservationId} and status in ('reserved', 'charging', 'payment_due', 'paid') returning id, product, email, account_id`;
  if (!r) return;
  await issueFounderLicence(r, invoice.id ?? null);
}

async function reservationDue(reservationId: string, invoice: Stripe.Invoice) {
  const [r] = await db()<{ email: string; product: string }[]>`
    update reservations set status = 'payment_due', payment_due_since = coalesce(payment_due_since, now()), invoice_url = ${invoice.hosted_invoice_url ?? null}
    where id = ${reservationId} and status in ('charging', 'reserved') returning email, product`;
  if (!r) return;
  const name = (await waitlistProduct(r.product))?.name ?? r.product;
  await mailSafely(
    r.email,
    `Complete your ${name} payment`,
    `${name} is released, but we couldn't charge the card saved for your founder's place. Your place and price are held for ${PAYMENT_HOLD_DAYS} days.

Complete your payment here: ${invoice.hosted_invoice_url}

Emruz`,
  );
}

type ChargeRow = {
  id: string; product: string; price_cents: number; stripe_customer_id: string; stripe_payment_method_id: string; invoice_id: string | null;
};

/**
 * Charge one reservation through an invoice. Idempotent per reservation, so a retry after a crash reuses
 * the same invoice. The Stripe price must still be the price locked at reservation (#125, logic-1).
 */
async function chargeReservation(r: ChargeRow, price: Stripe.Price, tax: boolean) {
  if (price.unit_amount !== r.price_cents) {
    throw new Error(`Stripe price ${price.id} is ${price.unit_amount} cents, the reservation is locked at ${r.price_cents}`);
  }
  const s = stripe();
  // An invoice from an interrupted run is reused. A new one's idempotency key includes the
  // settings it was made with, so a retry after a refused request (bad settings) can succeed.
  let invoice = r.invoice_id ? await s.invoices.retrieve(r.invoice_id) : await s.invoices.create(
    {
      customer: r.stripe_customer_id,
      collection_method: 'charge_automatically',
      default_payment_method: r.stripe_payment_method_id,
      pending_invoice_items_behavior: 'exclude',
      auto_advance: false,
      automatic_tax: { enabled: tax },
      description: "Founder's lifetime licence",
      metadata: { product: r.product, kind: 'reservation', reservation: r.id },
    },
    { idempotencyKey: `reservation-${r.id}-invoice-${price.id}-${tax ? 'tax' : 'notax'}` },
  );
  await db()`update reservations set invoice_id = ${invoice.id} where id = ${r.id}`;
  if (invoice.status === 'draft') {
    await s.invoiceItems.create(
      { customer: r.stripe_customer_id, invoice: invoice.id, pricing: { price: price.id } },
      { idempotencyKey: `reservation-${r.id}-item-${invoice.id}` },
    );
    invoice = await s.invoices.finalizeInvoice(invoice.id!, {}, { idempotencyKey: `reservation-${r.id}-finalize-${invoice.id}` });
  }
  if (invoice.status === 'paid') return reservationPaid(r.id, invoice);
  try {
    invoice = await s.invoices.pay(invoice.id!, { off_session: true });
  } catch (e) {
    console.error(`reservation ${r.id} charge failed`, e);
    invoice = await s.invoices.retrieve(invoice.id!);
  }
  if (invoice.status === 'paid') await reservationPaid(r.id, invoice);
  else await reservationDue(r.id, invoice);
}

/**
 * A charge that threw (Stripe or database error, or a price mismatch): counted, with the error kept for
 * admin. The row stays "charging" and is picked up again after 15 minutes; after MAX_CHARGE_ATTEMPTS it
 * moves to payment_due (#125, edge-4). The founder gets the payment link only if an invoice exists.
 */
async function chargeFailed(r: ChargeRow, e: unknown) {
  const error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
  const [row] = await db()<{ charge_attempts: number; invoice_id: string | null }[]>`
    update reservations set charge_attempts = charge_attempts + 1, charge_error = ${error}
    where id = ${r.id} and status = 'charging' returning charge_attempts, invoice_id`;
  if (!row || row.charge_attempts < MAX_CHARGE_ATTEMPTS) return;
  await logEvent('reservation_charge_failed', { product: r.product, id: r.id, attempts: row.charge_attempts, error }, { actor: 'launch' });
  const invoice = row.invoice_id ? await stripe().invoices.retrieve(row.invoice_id).catch(() => null) : null;
  if (invoice?.hosted_invoice_url && invoice.status === 'open') return reservationDue(r.id, invoice);
  await db()`update reservations set status = 'payment_due', payment_due_since = coalesce(payment_due_since, now())
    where id = ${r.id} and status = 'charging'`;
}

/** invoice.paid for a reservation invoice (for example after the founder paid the payment link). */
export async function onReservationInvoicePaid(inv: Stripe.Invoice) {
  const id = inv.metadata?.reservation;
  if (id) await reservationPaid(id, inv);
}

export async function onReservationInvoiceFailed(inv: Stripe.Invoice) {
  const id = inv.metadata?.reservation;
  if (id) await reservationDue(id, inv);
}

/**
 * Refund or lost dispute: product licences by payment intent, or by the invoice that payment belongs to
 * (founder licences may have only the invoice, #125, logic-4).
 */
export async function revokeLicencesForPayment(paymentIntent: string | null, category: 'refund' | 'chargeback'): Promise<number> {
  if (!paymentIntent) return 0;
  const n = await revokeLicences({ paymentIntent }, category);
  if (n) return n;
  const payments = await stripe().invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: paymentIntent }, limit: 1 });
  const invoiceId = sid(payments.data[0]?.invoice);
  if (!invoiceId) return 0;
  // An Emruz Suite founder lifetime is a subscription, found through its reservation (#140)
  return (await revokeLicences({ invoiceId }, category)) + (await revokeSuiteForInvoice(invoiceId, category));
}

/**
 * Release a place whose payment hold ended. The invoice must be voided first: a void that fails, or an
 * invoice paid meanwhile, keeps the place (paid issues the licence), so nobody pays without a licence
 * (#125, logic-2). Returns true when released.
 */
async function releaseHold(h: { id: string; email: string; invoice_id: string | null }): Promise<boolean> {
  if (h.invoice_id) {
    const s = stripe();
    let invoice = await s.invoices.retrieve(h.invoice_id);
    if (invoice.status === 'paid') {
      await reservationPaid(h.id, invoice);
      return false;
    }
    if (invoice.status === 'draft') await s.invoices.del(h.invoice_id);
    else if (invoice.status === 'open' || invoice.status === 'uncollectible') {
      try {
        await s.invoices.voidInvoice(h.invoice_id);
      } catch (e) {
        console.error(`void ${h.invoice_id} failed`, e);
        invoice = await s.invoices.retrieve(h.invoice_id);
        if (invoice.status === 'paid') await reservationPaid(h.id, invoice);
        return false;
      }
    }
  }
  const [r] = await db()`update reservations set status = 'released' where id = ${h.id} and status = 'payment_due' returning id`;
  if (!r) return false;
  await mailSafely(h.email, "Your founder's place has been released", `We didn't receive payment within ${PAYMENT_HOLD_DAYS} days, so your founder's place has been released and the invoice cancelled.\n\nYou can still buy at the regular price.\n\nEmruz`);
  return true;
}

const BATCH = 20;
const CHARGE_CONCURRENCY = 4;
/** The tick stops starting new work after this long, below the function timeout (#125, edge-5). */
const TICK_BUDGET_MS = 7000;

type TickOut = { charged: number; failed: number; released: number; licences: number; betaLaunch: number; betaReminder: number; errors: number };

/**
 * Scheduled work (runs every 15 minutes): charge due reservations in small batches, release places whose
 * payment hold has ended, issue licences a failed run missed, and send the beta testers' launch offer and
 * reminder. Each offer runs on its own, so one failing doesn't stop the others; everything stops starting
 * new work at the time budget and carries on at the next tick.
 */
export async function runLaunchTick(now = Date.now(), budgetMs = TICK_BUDGET_MS): Promise<TickOut> {
  const started = Date.now();
  const more = () => Date.now() - started < budgetMs;
  const out: TickOut = { charged: 0, failed: 0, released: 0, licences: 0, betaLaunch: 0, betaReminder: 0, errors: 0 };
  const offers = await db()<Offer[]>`select * from product_offers where closed_at is not null and cancelled_at is null`;
  for (const o of offers) {
    if (offerPhase(o, now) !== 'launched') continue;
    try {
      await tickOffer(o, now, more, out);
    } catch (e) {
      out.errors++;
      console.error(`launch tick for ${o.product} failed`, e);
    }
  }
  return out;
}

async function tickOffer(o: Offer, now: number, more: () => boolean, out: TickOut) {
  // Charge: claim reserved rows (and stale "charging" rows left by an interrupted or failed run) whose
  // founder had the announcement NOTICE_DAYS ago, while the offer is still not cancelled (sens-7)
  // A missing, failing or changed founder price would fail every charge and push each reservation to payment_due:
  // check it first and charge nothing this tick, with an alert once a day (Ship A review, edge-A3, edge-A7)
  const price = more() ? await priceFor(o.founder_key).catch((e) => (console.error(`founder price ${o.founder_key} lookup failed`, e), null)) : null;
  const priceOk = !!price && price.unit_amount === o.founder_cents;
  if (more() && !priceOk) {
    console.error(`charges for ${o.product} paused: founder price ${o.founder_key} is ${price ? `${price.unit_amount} cents, not ${o.founder_cents}` : 'missing'}`);
    if (await rateLimit(`founder-price-alert:${o.product}`, 1, 86_400).catch(() => false)) {
      await securityEvent('founder_price_problem', { product: o.product, lookupKey: o.founder_key, cents: price?.unit_amount ?? null, expected: o.founder_cents }).catch(() => {});
    }
  }
  if (more() && priceOk) {
    const tax = (await siteSettings()).stripeAutomaticTax;
    const due = await db()<ChargeRow[]>`
      update reservations set status = 'charging', charging_since = now() where id in (
        select r.id from reservations r where r.product = ${o.product}
          and (r.status = 'reserved' or (r.status = 'charging' and r.charging_since < now() - interval '15 minutes'))
          and r.notice_sent_at is not null and r.notice_sent_at <= now() - make_interval(days => ${NOTICE_DAYS})
          and exists (select 1 from product_offers p where p.product = r.product and p.cancelled_at is null and p.charge_at <= now())
        order by r.created_at limit ${BATCH} for update skip locked)
      returning id, product, price_cents, stripe_customer_id, stripe_payment_method_id, invoice_id`;
    const skipped: string[] = [];
    await mapLimit(due, CHARGE_CONCURRENCY, async (r) => {
      if (!more()) {
        skipped.push(r.id);
        return;
      }
      try {
        await chargeReservation(r, price!, tax);
        out.charged++;
      } catch (e) {
        out.failed++;
        console.error(`charge ${r.id} failed`, e);
        await chargeFailed(r, e).catch((e2) => console.error(`charge ${r.id}: recording the failure failed`, e2));
      }
    });
    // Claimed but not started before the time budget: back in the queue for the next tick
    if (skipped.length) {
      await db()`update reservations set status = 'reserved', charging_since = null
        where id = any(${skipped}) and status = 'charging' and invoice_id is null`;
    }
  }
  // Release places whose payment hold has ended (rows with no invoice wait for the admin: nobody could pay them)
  if (more()) {
    const holds = await db()<{ id: string; email: string; invoice_id: string | null; payment_due_since: Date }[]>`
      select id, email, invoice_id, payment_due_since from reservations
      where product = ${o.product} and status = 'payment_due' and invoice_url is not null`;
    for (const h of holds.filter((x) => holdExpired(x.payment_due_since, now))) {
      if (!more()) break;
      try {
        if (await releaseHold(h)) out.released++;
      } catch (e) {
        out.errors++;
        console.error(`release ${h.id} failed`, e);
      }
    }
  }
  // Paid with no licence: an earlier run failed between the two (edge-1)
  if (more()) {
    const orphans = await db()<(LicenceTarget & { invoice_id: string | null })[]>`
      select r.id, r.product, r.email, r.account_id, r.invoice_id from reservations r
      where r.product = ${o.product} and r.status = 'paid' and r.charged_at < now() - interval '10 minutes'
        and not exists (select 1 from product_licences l where l.reservation_id = r.id)
        and not exists (select 1 from subscriptions s where s.reservation_id = r.id)
      order by r.charged_at limit ${BATCH}`;
    for (const r of orphans) {
      if (!more()) break;
      try {
        await issueFounderLicence(r, r.invoice_id);
        out.licences++;
      } catch (e) {
        out.errors++;
        console.error(`licence for reservation ${r.id} failed`, e);
      }
    }
  }
  if (more()) out.betaLaunch += await betaLaunchEmails(o, now, more);
  if (more()) out.betaReminder += await betaReminderEmails(o, now, more);
}

type Tester = { id: string; email: string };

/**
 * The beta testers' launch email, once per licence (#125, edge-3): each licence is marked when its
 * email goes and a failed batch is retried at the next tick. Testers approved after release get it too.
 */
async function betaLaunchEmails(o: Offer, now: number, more: () => boolean): Promise<number> {
  if (!o.beta_cents || !o.charge_at) return 0;
  const end = betaWindowEnd(o.charge_at, o.beta_window_days);
  if (now >= end.getTime()) return 0;
  // The beta tester lifetime is a founder offer (#138): once its places or last day are gone, testers only hear when the beta ends
  const status = await betaOfferStatus(o, now);
  const name = (await waitlistProduct(o.product))?.name ?? o.product;
  const buyBy = status.ends;
  const mail = (t: Tester) =>
    !status.open || !buyBy
      ? {
          to: t.email,
          subject: `${name} is released`,
          text: `${name} is released, and thank you for testing it. The beta tester lifetime offer has closed, so your beta licence stops working on ${end.toISOString().slice(0, 10)}.

Emruz`,
        }
      : {
          to: t.email,
          subject: `${name} is released: your beta tester price`,
          text: `${name} is released, and thank you for testing it. As a beta tester you can keep it with a lifetime licence for ${dollars(o.beta_cents!)}, your key stays the same. It's a founder offer: ${status.left} of ${status.places} places left.

Buy before ${buyBy.toISOString().slice(0, 10)}: ${SITE_URL}/reserve/beta?product=${o.product}

The beta licence stops working on ${end.toISOString().slice(0, 10)}.

Emruz`,
        };
  const { sent } = await sendInChunks<Tester>({
    claim: (n) => db()<Tester[]>`
      update product_licences set launch_mailed_at = now() where id in (
        select id from product_licences where product = ${o.product} and kind = 'beta' and status = 'active' and launch_mailed_at is null
          and (expires_at is null or expires_at > now())
        order by created_at limit ${n} for update skip locked)
      returning id, email`,
    unclaim: (ids) => db()`update product_licences set launch_mailed_at = null where id = any(${ids})`,
    mail,
    send: sendEmailBatch,
    more,
  });
  if (!o.launch_sent_at) await db()`update product_offers set launch_sent_at = now() where product = ${o.product} and launch_sent_at is null`;
  return sent;
}

/** The reminder BETA_REMINDER_DAYS before the beta ends, once per licence still on the beta (#125, edge-3). */
async function betaReminderEmails(o: Offer, now: number, more: () => boolean): Promise<number> {
  if (!o.beta_cents || !betaReminderDue(o.charge_at, o.beta_window_days, null, now)) return 0;
  // No reminder once the beta tester lifetime has closed (#138)
  if (!(await betaOfferStatus(o, now)).open) return 0;
  const name = (await waitlistProduct(o.product))?.name ?? o.product;
  const end = betaWindowEnd(o.charge_at!, o.beta_window_days);
  const { sent } = await sendInChunks<Tester>({
    claim: (n) => db()<Tester[]>`
      update product_licences set reminder_mailed_at = now() where id in (
        select id from product_licences where product = ${o.product} and kind = 'beta' and status = 'active' and reminder_mailed_at is null
        order by created_at limit ${n} for update skip locked)
      returning id, email`,
    unclaim: (ids) => db()`update product_licences set reminder_mailed_at = null where id = any(${ids})`,
    mail: (t) => ({
      to: t.email,
      subject: `3 days left: keep ${name} for ${dollars(o.beta_cents!)}`,
      text: `Your ${name} beta licence ends on ${end.toISOString().slice(0, 10)}. Keep it with a lifetime licence for ${dollars(o.beta_cents!)}: ${SITE_URL}/reserve/beta?product=${o.product}\n\nEmruz`,
    }),
    send: sendEmailBatch,
    more,
  });
  if (!o.beta_reminded_at) await db()`update product_offers set beta_reminded_at = now() where product = ${o.product} and beta_reminded_at is null`;
  return sent;
}
