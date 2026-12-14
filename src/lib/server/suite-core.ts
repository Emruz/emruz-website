// Emruz Suite (#140): Motiv Pro, Motiv Brain and Kit Pass in one purchase. A suite purchase is a
// Motiv subscription with edition 'suite': one subscription ID, one MOTIV2 lease whose features add
// "brain", and every kit pack while the subscription grants a lease. Pure functions; tests load this file directly.
import 'server-only';

/** Launch product key (waiting list, founder reservation) and checkout metadata product. */
export const SUITE_PRODUCT = 'emruz-suite';
export const SUITE_NAME = 'Emruz Suite';
/** What is under the name, in this order. */
export const SUITE_INCLUDES = 'Motiv Pro, Motiv Brain, Kit Pass';

export type Edition = 'pro' | 'suite';
export const EDITIONS: readonly Edition[] = ['pro', 'suite'];
export const isEdition = (v: unknown): v is Edition => typeof v === 'string' && (EDITIONS as readonly string[]).includes(v);

/** Lease feature that unlocks Motiv Brain. Current Motiv builds ignore feature names they don't know. */
export const BRAIN_FEATURE = 'brain';

/** Lease features for an edition: Motiv Pro's, plus Brain for the suite. */
export const leaseFeatures = (edition: Edition, proFeatures: readonly string[]): string[] =>
  edition === 'suite' ? [...proFeatures, BRAIN_FEATURE] : [...proFeatures];

/** The edition a Stripe price sells, from its lookup key; null for any other price (left unchanged). */
export function editionForPrice(lookupKey: string | null | undefined): Edition | null {
  if (!lookupKey) return null;
  if (/^suite_(monthly|annual)$/.test(lookupKey)) return 'suite';
  if (/^motiv_(monthly|annual)$/.test(lookupKey)) return 'pro';
  return null;
}

/** Product name shown in emails and on the account page. */
export const editionName = (edition: Edition) => (edition === 'suite' ? SUITE_NAME : 'Motiv Pro');

/** Plans sold at checkout. The founder lifetime is a reservation (#114), not a checkout. */
export const SUITE_CHECKOUT_PLANS = ['monthly', 'annual'] as const;
export type SuiteCheckoutPlan = (typeof SUITE_CHECKOUT_PLANS)[number];
export const isSuiteCheckoutPlan = (v: unknown): v is SuiteCheckoutPlan =>
  typeof v === 'string' && (SUITE_CHECKOUT_PLANS as readonly string[]).includes(v);

/** Stripe lookup keys: suite_monthly, suite_annual, suite_founder_lifetime (product emruz_suite). */
export const suiteLookupKey = (plan: SuiteCheckoutPlan) => `suite_${plan}`;
export const SUITE_FOUNDER_KEY = 'suite_founder_lifetime';

/** USD, whole dollars. Must match Stripe and product_offers (migration 050). */
export const SUITE_PRICES = { monthly: 29, annual: 279, lifetime: 799 } as const;

/** The parts of a Stripe price the suite check needs. */
export interface SuitePriceFacts {
  active: boolean;
  type: string;
  currency: string;
  unit_amount: number | null;
  recurring: { interval: string; interval_count?: number } | null;
}

/** Why a Stripe price can't be sold for a suite plan, or null. The amount must match the page. */
export function suitePriceProblem(plan: SuiteCheckoutPlan, p: SuitePriceFacts): string | null {
  if (!p.active) return 'that price is archived in Stripe.';
  if (p.currency !== 'usd') return 'the price must be in USD.';
  const want = plan === 'monthly' ? 'month' : 'year';
  if (p.type !== 'recurring' || p.recurring?.interval !== want || (p.recurring.interval_count ?? 1) !== 1) return `the ${plan} price must recur every ${want}.`;
  if (p.unit_amount !== SUITE_PRICES[plan] * 100) return `the ${plan} price must be $${SUITE_PRICES[plan]}.`;
  return null;
}

/** A suite subscription as the kits need it. */
export interface SuiteHolding {
  plan: 'monthly' | 'annual' | 'lifetime';
  /** Whether the subscription would get a Motiv lease now (entitlementProblem is null). */
  entitled: boolean;
}

/**
 * Kit entitlements from the account's suite subscriptions: every pack ("all"), following new releases,
 * while the subscription grants a lease. Cancelling, refunding or revoking the suite ends them with it.
 */
export function suiteKitEntitlements(subs: SuiteHolding[]): { pack: 'all'; throughRef: null; kind: 'subscription' | 'lifetime' }[] {
  const live = subs.filter((s) => s.entitled);
  if (!live.length) return [];
  return [{ pack: 'all', throughRef: null, kind: live.some((s) => s.plan === 'lifetime') ? 'lifetime' : 'subscription' }];
}

/** Separate prices the suite replaces, for the page: Motiv Pro, Motiv Brain and Kit Pass added up. */
export function separateTotal(pro: number, brain: number, kitPass: number) {
  return pro + brain + kitPass;
}
