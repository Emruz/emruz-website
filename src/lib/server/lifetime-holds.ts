import 'server-only';
import type Stripe from 'stripe';
import { db, logEvent } from './db';
import { sendEmail } from './email';
import { closeNeeded, HOLD_MINUTES, type HoldOffer } from './lifetime-holds-core';
import { stripe } from './stripe';

export { holdText, HOLD_MINUTES, type HoldOffer } from './lifetime-holds-core';

/**
 * Founder lifetime checkout holds (#125, sens-4). Starting a lifetime checkout holds a place for
 * HOLD_MINUTES, counted with the places sold, so parallel checkouts can't pass the places. An ended
 * hold stops counting at once. Stripe keeps a session open at least 30 minutes, so its buyer can still
 * pay late. That is only closed when a new checkout needs the place: if sold, held and ended-but-open
 * checkouts together would pass the places, the oldest ended ones are closed (no scheduled job).
 */
export type Hold = { id: string; until: Date };
/** The transaction's query function, for counting sold places under the hold lock. */
export type Query = ReturnType<typeof db>;

/** Hold a place if sold + held places leave one; null when none is left. `countSold` runs under the same lock. */
export async function holdPlace(offer: HoldOffer, places: number, countSold: (tx: Query) => Promise<number>): Promise<Hold | null> {
  const r = await db().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${`lifetime-hold:${offer}`}))`;
    const sold = await countSold(tx as unknown as Query);
    const [{ held, ended }] = await tx<{ held: number; ended: number }[]>`
      select count(*) filter (where expires_at > now())::int as held, count(*) filter (where expires_at <= now())::int as ended
      from lifetime_holds where offer = ${offer} and completed_at is null and released_at is null`;
    if (sold + held >= places) return null;
    const [h] = await tx<{ id: string; expires_at: Date }[]>`insert into lifetime_holds (offer, expires_at)
      values (${offer}, now() + make_interval(mins => ${HOLD_MINUTES})) returning id, expires_at`;
    // Ended checkouts that could still be paid and would take this order past the places
    return { hold: { id: h.id, until: new Date(h.expires_at) }, close: closeNeeded(sold, held, ended, places) };
  });
  if (!r) return null;
  if (r.close) await expireHolds(offer, r.close).catch((e) => console.error('closing ended lifetime checkouts failed', e));
  return r.hold;
}

export async function attachHold(id: string, checkoutSession: string) {
  await db()`update lifetime_holds set checkout_session = ${checkoutSession} where id = ${id}`;
}

/** Checkout couldn't start: give the place back. */
export async function dropHold(id: string) {
  await db()`update lifetime_holds set released_at = now() where id = ${id} and completed_at is null`;
}

/** Minutes after a hold ends that its completion still counts as on time, for webhook delay. */
const WEBHOOK_GRACE_MINUTES = 2;

/**
 * The checkout completed. 'held' when it completed inside its hold (allowing for webhook delay),
 * 'late' when the hold had ended or there was none (a session begun before holds existed).
 */
export async function completeHold(checkoutSession: string): Promise<'held' | 'late'> {
  const [h] = await db()<{ on_time: boolean }[]>`
    update lifetime_holds set completed_at = coalesce(completed_at, now()) where checkout_session = ${checkoutSession}
    returning (released_at is null and completed_at <= expires_at + make_interval(mins => ${WEBHOOK_GRACE_MINUTES})) as on_time`;
  return h?.on_time ? 'held' : 'late';
}

/**
 * A late payment that took the offer past its places is refunded in full; the refund webhook then
 * revokes what it bought. Returns true when refunded.
 */
export async function refundIfOverPlaces(
  session: Stripe.Checkout.Session, hold: 'held' | 'late', sold: number, places: number, name: string,
): Promise<boolean> {
  if (hold === 'held') return false;
  // Places still held by buyers checking out on time count too, or they could pay past the places (Ship A review, logic-A2)
  const [held] = await db()<{ open: number }[]>`
    select count(*)::int as open from lifetime_holds o
    where o.offer = (select offer from lifetime_holds where checkout_session = ${session.id})
      and o.completed_at is null and o.released_at is null and o.expires_at > now()`;
  const open = held?.open ?? 0;
  if (sold + open <= places) return false;
  const paymentIntent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  if (!paymentIntent) return false;
  await stripe().refunds.create({ payment_intent: paymentIntent }, { idempotencyKey: `lifetime-over-places-${session.id}` });
  await logEvent('lifetime_over_places_refunded', { checkout: session.id, sold, open, places }, { actor: 'stripe' });
  const email = session.customer_details?.email || session.customer_email;
  if (email) {
    await sendEmail(
      email,
      `Your ${name} payment is refunded`,
      `Sorry: the last founder place for ${name} went while your checkout was open, so we refunded your payment in full.\n\nEmruz`,
      { kind: 'purchase' },
    ).catch((e) => console.error('over places refund email failed', e));
  }
  return true;
}

/**
 * Close the Stripe session of each ended hold of an offer, so it can't be paid. A session that
 * completed meanwhile is marked completed (it counts as sold); one Stripe can't close now is retried
 * by the next checkout.
 */
export async function expireHolds(offer: HoldOffer, limit = 20): Promise<{ closed: number; completed: number }> {
  const out = { closed: 0, completed: 0 };
  const rows = await db()<{ id: string; checkout_session: string | null }[]>`
    select id, checkout_session from lifetime_holds
    where offer = ${offer} and completed_at is null and released_at is null and expires_at <= now() order by expires_at limit ${limit}`;
  for (const h of rows) {
    if (h.checkout_session) {
      try {
        await stripe().checkout.sessions.expire(h.checkout_session);
      } catch (e) {
        const s = await stripe().checkout.sessions.retrieve(h.checkout_session).catch(() => null);
        if (s?.status === 'complete') {
          await db()`update lifetime_holds set completed_at = coalesce(completed_at, now()) where id = ${h.id}`;
          out.completed++;
          continue;
        }
        if (s?.status !== 'expired') {
          console.error(`closing checkout ${h.checkout_session} failed`, e);
          continue; // retried by the next checkout
        }
      }
    }
    await db()`update lifetime_holds set released_at = now() where id = ${h.id} and completed_at is null`;
    out.closed++;
  }
  return out;
}
