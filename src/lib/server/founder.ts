import 'server-only';
import { db } from './db';
import { founderLeft, founderOpen, type FounderTerms } from './founder-core';
import { siteSettings } from './settings';

export interface FounderStatus extends FounderTerms {
  open: boolean;
  sold: number;
  left: number;
}

/**
 * Motiv Pro founder lifetime (#138). Sold counts every lifetime bought through Stripe, refunded or
 * not and including those bought before #138, so refunds never reopen places. Staff grants don't count.
 */
export async function motivLifetimeOffer(now = Date.now()): Promise<FounderStatus> {
  const terms = (await siteSettings()).founder.motiv;
  const [r] = await db()<{ n: number }[]>`
    select count(*)::int as n from subscriptions
    where plan = 'lifetime' and not complimentary and stripe_checkout_session is not null`;
  return { ...terms, open: founderOpen(terms, r.n, now), sold: r.n, left: founderLeft(terms.places, r.n) };
}
