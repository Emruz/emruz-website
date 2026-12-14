import 'server-only';
import { db } from './db';
import { founderExpired, founderLeft, founderOpen } from './founder-core';
import { publishedInsights, type InsightRow } from './insights';
import { lifetimeOpen } from './kits/sales-core';
import { offerPhase, placesLeft } from './launch/core';
import { founderTerms, getOffer, takenPlaces, type Offer, type OfferView } from './launch/offer';
import { updates, type ProductUpdate } from './launch/updates';
import { motivLifetimesSold, type FounderStatus } from './founder';
import { kitLifetimesSold } from './kits/sales';
import { siteSettings } from './settings';
import { INSIGHTS, OFFERS, SALES, UPDATES } from './public-names';
import { snapshot } from './snapshot';
import { reviveDates } from './snapshot-core';
import { waitlistProduct } from './waitlist';

/**
 * What public pages show, read from snapshots so a page view doesn't wake the database (#179).
 * Checkout, the webhook and admin pages keep reading the database itself. Every change to what
 * these hold drops the snapshot (dropPublic); a missed drop shows at the latest after MAX_AGE_MS.
 */

export { dropPublic } from './public-names';

// ---------- Founder lifetimes sold ----------

async function salesCounts(): Promise<{ motiv: number; kits: number }> {
  return snapshot(SALES, async () => ({ motiv: await motivLifetimesSold(db()), kits: await kitLifetimesSold(db()) }));
}

/** Motiv Pro founder lifetime for /motiv (motivLifetimeOffer reads the database, for checkout). */
export async function publicMotivLifetime(now = Date.now()): Promise<FounderStatus> {
  const terms = (await siteSettings()).founder.motiv;
  const n = (await salesCounts()).motiv;
  return { ...terms, open: founderOpen(terms, n, now), sold: n, left: founderLeft(terms.places, n) };
}

/** Kits founder lifetime for /kits (lifetimeOffer reads the database, for checkout). */
export async function publicKitsLifetime(now = new Date()): Promise<{ open: boolean; sold: number; cap: number; until: string }> {
  const { places: cap, until } = (await siteSettings()).founder.kits;
  const n = (await salesCounts()).kits;
  return { open: lifetimeOpen(until, n, cap, now), sold: n, cap, until };
}

// ---------- Founder reservations (/motiv/brain, /suite) ----------

type OfferFacts = { offer: Offer; name: string; taken: number };

async function offerFacts(): Promise<Record<string, OfferFacts>> {
  const raw = await snapshot(OFFERS, async () => {
    const rows = await db()<{ product: string }[]>`select product from product_offers`;
    const out: Record<string, OfferFacts> = {};
    for (const { product } of rows) {
      const [offer, p, taken] = await Promise.all([getOffer(product), waitlistProduct(product), takenPlaces(product)]);
      if (offer && p) out[product] = { offer, name: p.name, taken };
    }
    return out;
  });
  return reviveDates(raw);
}

/** offerView for a public page, from the snapshot; null when there is no offer. */
export async function publicOfferView(product: string, now = Date.now()): Promise<OfferView | null> {
  const f = (await offerFacts())[product];
  if (!f) return null;
  const terms = await founderTerms(product);
  return { offer: f.offer, name: f.name, phase: offerPhase(f.offer, now), terms, expired: founderExpired(terms.until, now), taken: f.taken, left: placesLeft(terms.places, f.taken) };
}

// ---------- Insights ----------

const INSIGHTS_KEPT = 100;

/** Published insights, newest first. */
export async function publicInsights(limit = INSIGHTS_KEPT): Promise<InsightRow[]> {
  const rows = reviveDates(await snapshot(INSIGHTS, () => publishedInsights(INSIGHTS_KEPT)));
  return rows.slice(0, limit);
}

/** A published insight, or null (drafts are read from the database for admins). */
export async function publicInsight(slug: string): Promise<InsightRow | null> {
  return (await publicInsights()).find((i) => i.slug === slug) ?? null;
}

// ---------- Product updates ----------

/** Public updates for a product page. */
export async function publicUpdates(product: string): Promise<ProductUpdate[]> {
  const all = reviveDates(
    await snapshot(UPDATES, async () => {
      const rows = await db()<{ product: string }[]>`select distinct product from product_updates where is_public`;
      const out: Record<string, ProductUpdate[]> = {};
      for (const { product: p } of rows) out[p] = await updates(p, true);
      return out;
    }),
  );
  return all[product] ?? [];
}
