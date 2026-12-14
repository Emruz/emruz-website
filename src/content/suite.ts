// Emruz Suite page copy and price comparison (#140). Prices must match Stripe (product emruz_suite,
// lookup keys suite_monthly, suite_annual, suite_founder_lifetime) and product_offers (migration 050).
import { motivPlans } from './products';
import { kitOffers } from './kits';

export const SUITE_USD = { monthly: 29, annual: 279, lifetime: 799 } as const;

/** Motiv Brain prices, as product_offers row motiv-brain (migration 043) and docs/launches.md. */
export const BRAIN_USD = { monthly: 9, annual: 99, lifetime: 199 } as const;

const pro = (p: 'monthly' | 'annual' | 'lifetime') => motivPlans.find((x) => x.plan === p)!.usd;
const pass = kitOffers.find((k) => k.pack === 'all')!.prices;

/** Motiv Pro, Motiv Brain and Kit Pass bought separately, for the same plan. */
export const separateUsd = {
  monthly: pro('monthly') + BRAIN_USD.monthly + pass.month,
  annual: pro('annual') + BRAIN_USD.annual + pass.year,
  lifetime: pro('lifetime') + BRAIN_USD.lifetime + (pass.lifetime ?? 0),
};

export const suitePlans = [
  { plan: 'monthly', name: 'Monthly', price: `$${SUITE_USD.monthly}`, period: 'a month', note: `Renews every month until you cancel. Cancel any time from your account page. $${separateUsd.monthly} a month bought separately.` },
  { plan: 'annual', name: 'Yearly', price: `$${SUITE_USD.annual}`, period: 'a year', note: `Renews every year until you cancel. Cancel any time from your account page. $${separateUsd.annual} a year bought separately.` },
] as const;

/** What the suite includes. Brain is listed as it stands today: not released yet. */
export const suiteIncludes = [
  { title: 'Motiv Pro', text: 'Every Pro feature in Motiv, the private meeting assistant, on up to the number of computers your subscription allows.' },
  { title: 'Motiv Brain', text: 'Not released yet. Included from its release, planned as a desktop app. Until then the suite is sold only as a founder reservation, charged at release.' },
  { title: 'Kit Pass', text: 'Every Emruz kit, including packs added later, through your Emruz account.' },
];

export const suiteFaq = [
  {
    q: 'What do I get today?',
    a: 'Nothing yet: Motiv Brain is not released, so the suite is not sold yet. While the founder offer is open you can reserve a founder lifetime; nothing is charged until Motiv Brain is released, and on that day you get Motiv Pro, Motiv Brain and Kit Pass together.',
  },
  {
    q: 'How do I use it?',
    a: 'You get one subscription ID by email. It activates Motiv Pro and Motiv Brain on your computers, and the kits work through the Emruz account you bought with.',
  },
  {
    q: 'What happens if I cancel or get a refund?',
    a: 'Motiv Pro, Motiv Brain and the kits end together. A cancelled subscription keeps working to the end of the period you paid for. See the terms for refunds.',
  },
  {
    q: 'I already have Motiv Pro or Kit Pass.',
    a: 'They keep working. The suite is a separate purchase; cancel the separate subscription in your account if you move to the suite.',
  },
];
