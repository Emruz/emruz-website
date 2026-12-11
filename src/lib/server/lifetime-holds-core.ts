// Founder lifetime checkout holds (#125, sens-4). Pure; tests load this file directly.
import 'server-only';

export type HoldOffer = 'motiv' | 'kits' | 'brain_beta';

/** Minutes a place is held while the buyer is on Stripe's checkout page. */
export const HOLD_MINUTES = 9;

/** Shown above Stripe's pay button: Stripe's hosted page can't run a countdown, so it names the time. */
export const holdText = (until: Date) =>
  `Your founder place is held for ${HOLD_MINUTES} minutes, until ${until.toISOString().slice(11, 16)} UTC. Complete payment by then. If you pay later and the last places have sold, we refund you in full automatically.`;

/**
 * How many ended-but-open checkouts to close for a new hold: none while sold, held, the new hold and
 * every ended checkout fit in the places; otherwise just enough of them (#125).
 */
export const closeNeeded = (sold: number, held: number, ended: number, places: number) =>
  Math.min(ended, Math.max(0, sold + held + 1 + ended - places));
