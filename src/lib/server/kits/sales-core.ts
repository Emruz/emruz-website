// Emruz kit pack sales (#68): plans, Stripe lookup keys and what an account may buy.
// Pure functions; tests load this file directly.
import 'server-only';

/** Kits release tags: vYY.MM.N since emruz-kits #116, vYYYY.MM.N before (#185). */
const REF = /^v(\d{2}|\d{4})\.(\d{1,2})\.(\d{1,4})$/;
/** Year, month and number of a release tag; a two-digit year is 20YY, so v26.12.9 sorts above v2026.12.8. */
function refParts(ref: string): number[] {
  const [y, m, n] = REF.exec(ref)!.slice(1).map(Number);
  return [y < 100 ? 2000 + y : y, m, n];
}

/** Release tag order, as compareRefs in content-core. */
function compareRefs(a: string, b: string): number {
  const x = refParts(a);
  const y = refParts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** No upgrade plan since #164: one-time stays at the release bought; subscribe for new releases. */
export const KIT_PLANS = ['once', 'month', 'year', 'lifetime'] as const;
export type KitPlan = (typeof KIT_PLANS)[number];
export type KitKind = 'once' | 'subscription' | 'lifetime';

export const isKitPlan = (v: unknown): v is KitPlan => typeof v === 'string' && (KIT_PLANS as readonly string[]).includes(v);
export const isSubscriptionPlan = (p: KitPlan) => p === 'month' || p === 'year';
export const kindFor = (p: KitPlan): KitKind => (isSubscriptionPlan(p) ? 'subscription' : p);
/** Stored in kit_entitlements.subscription_type (#71), in the words used for it everywhere else. */
export type SubscriptionType = 'monthly' | 'annual';
export const subscriptionType = (p: KitPlan): SubscriptionType | null => (p === 'month' ? 'monthly' : p === 'year' ? 'annual' : null);
/** One-time purchases held at the release bought; lifetime and subscriptions follow new releases. */
export const heldAtRelease = (p: KitPlan) => p === 'once';
/** The founder lifetime is on the all-kits bundle only. */
export const LIFETIME_PACK = 'all';

/** Stripe price lookup key, for example kits_release_once. */
export const lookupKey = (pack: string, plan: KitPlan) => `kits_${pack}_${plan}`;

/** Packs that can be bought: every pack in the release, plus the "all" bundle. */
export const sellablePacks = (manifestPacks: string[]) => [...manifestPacks, 'all'];

export interface OwnedEntitlement {
  pack: string;
  /** null follows new releases (subscription, lifetime or staff grant). */
  throughRef: string | null;
  kind?: KitKind | null;
}

/** What an account has for one pack, counting the "all" bundle. */
export type Holding = { state: 'none' } | { state: 'latest' } | { state: 'held'; ref: string; own: boolean };

/**
 * latest: always current (a subscription or open grant), or held at the latest release.
 * held: held at an older release; own when an entitlement for this pack (or "all" for the
 * bundle) is the one held, not the bundle covering a single kit.
 */
export function holding(pack: string, ents: OwnedEntitlement[], latest: string): Holding {
  const covering = ents.filter((e) => e.pack === pack || e.pack === 'all');
  if (!covering.length) return { state: 'none' };
  if (covering.some((e) => e.throughRef === null || compareRefs(e.throughRef, latest) >= 0)) return { state: 'latest' };
  const own = ents.filter((e) => e.pack === pack && e.throughRef !== null);
  const best = (list: OwnedEntitlement[]) => list.map((e) => e.throughRef!).sort((a, b) => compareRefs(b, a))[0];
  if (own.length) return { state: 'held', ref: best(own), own: true };
  return { state: 'held', ref: best(covering), own: false };
}

export type BuyCheck = { ok: true } | { ok: false; reason: 'unknown_pack' | 'owned' | 'lifetime_closed' };

/** The founder lifetime (#138): open through `until` (UTC) and while fewer than `cap` have bought. */
export function lifetimeOpen(until: string | null, sold: number, cap: number, now: Date): boolean {
  if (!until || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return false;
  const end = Date.parse(`${until}T23:59:59.999Z`);
  return Number.isFinite(end) && now.getTime() <= end && sold < cap;
}

/**
 * Whether an account may start this checkout. `lifetimeOffer` says whether the
 * founder lifetime is open. A subscriber may move to lifetime. An owner of an older release
 * buys the kit again at the full price or subscribes; a kit owner pays the full Kit Pass price (#164).
 */
export function canBuy(pack: string, plan: KitPlan, ents: OwnedEntitlement[], latest: string, manifestPacks: string[], lifetimeOffer = false): BuyCheck {
  if (!sellablePacks(manifestPacks).includes(pack)) return { ok: false, reason: 'unknown_pack' };
  if (plan === 'lifetime') {
    if (pack !== LIFETIME_PACK) return { ok: false, reason: 'unknown_pack' };
    if (ents.some((e) => e.pack === LIFETIME_PACK && (e.kind === 'lifetime' || (e.throughRef === null && e.kind !== 'subscription')))) return { ok: false, reason: 'owned' };
    return lifetimeOffer ? { ok: true } : { ok: false, reason: 'lifetime_closed' };
  }
  const h = holding(pack, ents, latest);
  if (h.state === 'latest') return { ok: false, reason: 'owned' };
  return { ok: true };
}

/** Subscription statuses that end access. past_due keeps access while Stripe retries. */
export const subscriptionEnded = (status: string) => status === 'canceled' || status === 'unpaid' || status === 'incomplete_expired';

