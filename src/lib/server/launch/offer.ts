import 'server-only';
import type Stripe from 'stripe';
import { accountForEmail } from '../accounts';
import { SITE_URL } from '../config';
import { db, logEvent } from '../db';
import { sendEmail, sendEmailBatch } from '../email';
import { siteSettings } from '../settings';
import { stripe } from '../stripe';
import { waitlistProduct } from '../waitlist';
import {
  betaOfferOpen, betaReminderDue, betaWindowEnd, canReserve, chargeAtFor, dollars, HOLDS_PLACE, holdExpired, NOTICE_DAYS, offerPhase, PAYMENT_HOLD_DAYS,
  placesLeft, type OfferPhase, type OfferRow, type ReserveCheck,
} from './core';
import { founderEnd, founderExpired, founderLeft, founderOpen, type FounderOffer, type FounderTerms } from '../founder-core';
import { createLicence, licenceEmail } from './licences';
import { checkLink, signedLink } from './links';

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

/** Site settings key for a launch product's founder terms. Emruz Suite is added here once it exists. */
const FOUNDER_KEY: Record<string, FounderOffer> = { 'motiv-brain': 'brain' };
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
    cancel_url: `${SITE_URL}/${product === 'motiv-brain' ? 'motiv/brain' : ''}#founder`,
  });
  return { ok: true, url: session.url! };
}

const sid = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null);

async function detachCard(pm: string | null) {
  if (!pm) return;
  try {
    await stripe().paymentMethods.detach(pm);
  } catch (e) {
    console.error('detach payment method failed', e);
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
    // Same email reserving again: the new card replaces the old one
    const [existing] = await tx<{ id: string; stripe_payment_method_id: string | null }[]>`
      select id, stripe_payment_method_id from reservations
      where product = ${product} and lower(email) = ${email} and status = 'reserved' for update`;
    if (existing) {
      await tx`update reservations set stripe_payment_method_id = ${pm}, stripe_customer_id = ${customer}, checkout_session = ${session.id}
        where id = ${existing.id}`;
      return { kind: 'card_updated' as const, oldPm: existing.stripe_payment_method_id, id: existing.id };
    }
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from reservations where product = ${product} and status = any(${HOLDING})`;
    // The last day is judged when checkout started, so a checkout begun on the last day still counts (#138)
    const ok = canReserve(o, n, false, terms, session.created * 1000).ok;
    const [row] = await tx<{ id: string }[]>`insert into reservations (product, email, account_id, price_cents, status, checkout_session,
        stripe_customer_id, stripe_payment_method_id)
      values (${product}, ${email}, ${accountId}, ${o.founder_cents}, ${ok ? 'reserved' : 'released'}, ${session.id}, ${customer}, ${pm})
      returning id`;
    return ok ? { kind: 'reserved' as const, id: row.id, cents: o.founder_cents } : { kind: 'full' as const };
  });

  switch (outcome.kind) {
    case 'reserved':
      await logEvent('reservation_made', { product }, { accountId, actor: 'stripe' });
      await sendEmail(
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
      await sendEmail(email, `Your ${name} reservation card was updated`, `The card for your ${name} founder's reservation has been updated. Nothing has been charged.\n\nEmruz\n\nCancel at no cost before the charge: ${cancelLink(outcome.id)}`);
      break;
    case 'full':
      await detachCard(pm);
      await sendEmail(email, `${name} founder's places are taken`, `Sorry: the last founder's place for ${name} was taken while you were checking out. Your card was not saved and nothing was charged.\n\nYou're welcome to join the waiting list for launch news.\n\nEmruz`);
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
  const name = (await waitlistProduct(r.product))?.name ?? r.product;
  await logEvent('reservation_cancelled', { product: r.product }, { actor: 'founder' });
  await sendEmail(r.email, `Your ${name} reservation is cancelled`, `Your founder's reservation for ${name} is cancelled. Your card has been removed and nothing was charged.\n\nEmruz`);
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

/**
 * Close the offer: the product is ready. Sends the launch announcement to every founder and
 * schedules the charge NOTICE_DAYS later. Beta licences end at the close of the beta offer.
 * There is no postpone; Project cancelled is the only way back.
 */
export async function closeOffer(product: string, subject: string, body: string, actor: string): Promise<string | null> {
  const o = await getOffer(product);
  if (!o) return 'No offer for this product.';
  if (offerPhase(o) !== 'open' && offerPhase(o) !== 'off') return 'The offer is already closed or cancelled.';
  const now = new Date();
  const chargeAt = chargeAtFor(now);
  const updated = await db()`update product_offers set is_open = false, closed_at = ${now}, closed_by = ${actor}, charge_at = ${chargeAt}
    where product = ${product} and closed_at is null and cancelled_at is null returning product`;
  if (!updated.length) return 'The offer is already closed.';
  await db()`update product_licences set expires_at = ${betaWindowEnd(chargeAt, o.beta_window_days)}, updated_at = now()
    where product = ${product} and kind = 'beta' and status = 'active'`;
  const name = (await waitlistProduct(product))?.name ?? product;
  const founders = await db()<{ id: string; email: string }[]>`
    select id, email from reservations where product = ${product} and status = 'reserved'`;
  const sent = await sendEmailBatch(
    founders.map((f) => ({
      to: f.email,
      subject,
      text: `${body}\n\nEmruz\n\n\nIf you no longer wish to receive ${name}, you can cancel before the charge: ${cancelLink(f.id)}`,
    })),
  );
  await logEvent('offer_closed', { product, chargeAt: chargeAt.toISOString(), founders: founders.length, sent }, { actor });
  return null;
}

/** Project cancelled: every reservation is cancelled and every saved card removed. Final. */
export async function cancelProject(product: string, actor: string): Promise<string | null> {
  const o = await getOffer(product);
  if (!o) return 'No offer for this product.';
  const phase = offerPhase(o);
  if (phase === 'cancelled') return 'Already cancelled.';
  if (phase === 'launched') return 'Charges have already run; refund in Stripe instead.';
  const name = (await waitlistProduct(product))?.name ?? product;
  await db()`update product_offers set is_open = false, cancelled_at = now(), cancelled_by = ${actor} where product = ${product}`;
  const rows = await db()<{ email: string; stripe_payment_method_id: string | null }[]>`
    update reservations set status = 'project_cancelled', cancelled_at = now() where product = ${product} and status = 'reserved'
    returning email, stripe_payment_method_id`;
  for (const r of rows) await detachCard(r.stripe_payment_method_id);
  const sent = await sendEmailBatch(
    rows.map((r) => ({
      to: r.email,
      subject: `${name}: your reservation is cancelled`,
      text: `We're sorry: we've decided not to release ${name} as planned, so your founder's reservation is cancelled. Your card has been removed and nothing was charged.\n\nThank you for your support.\n\nEmruz`,
    })),
  );
  await logEvent('project_cancelled', { product, reservations: rows.length, sent }, { actor });
  return null;
}

export interface ReservationRow {
  id: string;
  email: string;
  status: string;
  price_cents: number;
  created_at: Date;
  charged_at: Date | null;
  payment_due_since: Date | null;
}

export async function reservationList(product: string): Promise<ReservationRow[]> {
  return db()<ReservationRow[]>`select id, email, status, price_cents, created_at, charged_at, payment_due_since
    from reservations where product = ${product} order by created_at`;
}

// ---------- Charging (scheduled) ----------

/** Paid: mark the reservation and issue the lifetime licence, once. */
async function reservationPaid(reservationId: string, invoice: Stripe.Invoice) {
  const [r] = await db()<{ id: string; product: string; email: string; account_id: string | null }[]>`
    update reservations set status = 'paid', charged_at = coalesce(charged_at, now()), payment_due_since = null
    where id = ${reservationId} and status in ('reserved', 'charging', 'payment_due') returning id, product, email, account_id`;
  if (!r) return;
  const payments = await stripe().invoicePayments.list({ invoice: invoice.id!, limit: 1 }).catch(() => null);
  const paymentIntent = sid(payments?.data[0]?.payment?.payment_intent);
  const { key, created } = await createLicence(
    { product: r.product, email: r.email, accountId: r.account_id, kind: 'lifetime', source: 'founder', reservationId: r.id, invoiceId: invoice.id, paymentIntent },
    'stripe',
  );
  if (created && key) await licenceEmail(r.email, (await waitlistProduct(r.product))?.name ?? r.product, key, 'lifetime');
}

async function reservationDue(reservationId: string, invoice: Stripe.Invoice) {
  const [r] = await db()<{ email: string; product: string }[]>`
    update reservations set status = 'payment_due', payment_due_since = coalesce(payment_due_since, now()), invoice_url = ${invoice.hosted_invoice_url ?? null}
    where id = ${reservationId} and status in ('charging', 'reserved') returning email, product`;
  if (!r) return;
  const name = (await waitlistProduct(r.product))?.name ?? r.product;
  await sendEmail(
    r.email,
    `Complete your ${name} payment`,
    `${name} is released, but we couldn't charge the card saved for your founder's place. Your place and price are held for ${PAYMENT_HOLD_DAYS} days.

Complete your payment here: ${invoice.hosted_invoice_url}

Emruz`,
  );
}

/** Charge one reservation through an invoice. Idempotent per reservation, so a retry after a crash reuses the same invoice. */
type ChargeRow = { id: string; product: string; stripe_customer_id: string; stripe_payment_method_id: string; invoice_id: string | null };

async function chargeReservation(r: ChargeRow, offer: Offer) {
  const price = await priceFor(offer.founder_key);
  if (!price) throw new Error(`No price ${offer.founder_key}`);
  const tax = (await siteSettings()).stripeAutomaticTax;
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

/** invoice.paid for a reservation invoice (for example after the founder paid the payment link). */
export async function onReservationInvoicePaid(inv: Stripe.Invoice) {
  const id = inv.metadata?.reservation;
  if (id) await reservationPaid(id, inv);
}

export async function onReservationInvoiceFailed(inv: Stripe.Invoice) {
  const id = inv.metadata?.reservation;
  if (id) await reservationDue(id, inv);
}

const BATCH = 20;

/**
 * Scheduled work (runs every 15 minutes): charge due reservations in small batches, release
 * places whose payment hold has ended, and send the beta testers' launch offer and reminder.
 */
export async function runLaunchTick(now = Date.now()): Promise<Record<string, number>> {
  const out = { charged: 0, released: 0, betaLaunch: 0, betaReminder: 0 };
  const offers = await db()<Offer[]>`select * from product_offers where closed_at is not null and cancelled_at is null`;
  for (const o of offers) {
    if (offerPhase(o, now) !== 'launched') continue;
    // Charge: claim reserved rows (and stale "charging" rows left by an interrupted run)
    const due = await db()<ChargeRow[]>`
      update reservations set status = 'charging', charging_since = now() where id in (
        select id from reservations where product = ${o.product}
          and (status = 'reserved' or (status = 'charging' and charging_since < now() - interval '15 minutes'))
        order by created_at limit ${BATCH} for update skip locked)
      returning id, product, stripe_customer_id, stripe_payment_method_id, invoice_id`;
    for (const r of due) {
      try {
        await chargeReservation(r, o);
        out.charged++;
      } catch (e) {
        console.error(`charge ${r.id} failed`, e);
      }
    }
    // Release places whose payment hold has ended
    const holds = await db()<{ id: string; email: string; invoice_id: string | null; payment_due_since: Date }[]>`
      select id, email, invoice_id, payment_due_since from reservations where product = ${o.product} and status = 'payment_due'`;
    for (const h of holds.filter((x) => holdExpired(x.payment_due_since, now))) {
      if (h.invoice_id) await stripe().invoices.voidInvoice(h.invoice_id).catch((e) => console.error('void failed', e));
      const [r] = await db()`update reservations set status = 'released' where id = ${h.id} and status = 'payment_due' returning id`;
      if (r) {
        out.released++;
        await sendEmail(h.email, "Your founder's place has been released", `We didn't receive payment within ${PAYMENT_HOLD_DAYS} days, so your founder's place has been released and the invoice cancelled.\n\nYou can still buy at the regular price.\n\nEmruz`).catch(() => {});
      }
    }
    out.betaLaunch += await betaLaunchEmails(o, now);
    out.betaReminder += await betaReminderEmails(o, now);
  }
  return out;
}

async function betaTesters(product: string) {
  return db()<{ email: string }[]>`select email from product_licences where product = ${product} and kind = 'beta' and status = 'active'`;
}

async function betaLaunchEmails(o: Offer, now: number): Promise<number> {
  if (o.launch_sent_at || !o.beta_cents || !o.charge_at) return 0;
  // The beta tester lifetime is a founder offer (#138): once its places or last day are gone, testers only hear when the beta ends.
  // Read before the claim, so a failed read retries on the next tick instead of losing the email (#149 review)
  const status = await betaOfferStatus(o, now);
  const [claimed] = await db()`update product_offers set launch_sent_at = now() where product = ${o.product} and launch_sent_at is null returning product`;
  if (!claimed) return 0;
  const name = (await waitlistProduct(o.product))?.name ?? o.product;
  const end = betaWindowEnd(o.charge_at, o.beta_window_days);
  const testers = await betaTesters(o.product);
  const buyBy = status.ends;
  if (!status.open || !buyBy) {
    return sendEmailBatch(
      testers.map((t) => ({
        to: t.email,
        subject: `${name} is released`,
        text: `${name} is released, and thank you for testing it. The beta tester lifetime offer has closed, so your beta licence stops working on ${end.toISOString().slice(0, 10)}.

Emruz`,
      })),
    );
  }
  return sendEmailBatch(
    testers.map((t) => ({
      to: t.email,
      subject: `${name} is released: your beta tester price`,
      text: `${name} is released, and thank you for testing it. As a beta tester you can keep it with a lifetime licence for ${dollars(o.beta_cents!)}, your key stays the same. It's a founder offer: ${status.left} of ${status.places} places left.

Buy before ${buyBy.toISOString().slice(0, 10)}: ${SITE_URL}/reserve/beta?product=${o.product}

The beta licence stops working on ${end.toISOString().slice(0, 10)}.

Emruz`,
    })),
  );
}

async function betaReminderEmails(o: Offer, now: number): Promise<number> {
  if (!o.beta_cents || !betaReminderDue(o.charge_at, o.beta_window_days, o.beta_reminded_at, now)) return 0;
  const [claimed] = await db()`update product_offers set beta_reminded_at = now() where product = ${o.product} and beta_reminded_at is null returning product`;
  if (!claimed) return 0;
  // No reminder once the beta tester lifetime has closed (#138)
  if (!(await betaOfferStatus(o, now)).open) return 0;
  const name = (await waitlistProduct(o.product))?.name ?? o.product;
  const end = betaWindowEnd(o.charge_at!, o.beta_window_days);
  return sendEmailBatch(
    (await betaTesters(o.product)).map((t) => ({
      to: t.email,
      subject: `3 days left: keep ${name} for ${dollars(o.beta_cents!)}`,
      text: `Your ${name} beta licence ends on ${end.toISOString().slice(0, 10)}. Keep it with a lifetime licence for ${dollars(o.beta_cents!)}: ${SITE_URL}/reserve/beta?product=${o.product}\n\nEmruz`,
    })),
  );
}
