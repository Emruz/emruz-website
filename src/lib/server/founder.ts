import 'server-only';
import { db } from './db';
import { founderLeft, founderOpen, type FounderTerms } from './founder-core';
import type { Query } from './lifetime-holds';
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
  const n = await motivLifetimesSold(db());
  return { ...terms, open: founderOpen(terms, n, now), sold: n, left: founderLeft(terms.places, n) };
}

/** Motiv Pro lifetimes sold, with the given query function (also used under the checkout hold lock, #125). */
export async function motivLifetimesSold(sql: Query): Promise<number> {
  const [r] = await sql<{ n: number }[]>`
    select count(*)::int as n from subscriptions
    where plan = 'lifetime' and edition = 'pro' and not complimentary and stripe_checkout_session is not null`;
  return r.n;
}
