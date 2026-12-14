// Emruz kit packs and prices (#68, #164). Prices must match the Stripe prices with
// lookup keys kits_<pack>_<plan> (see docs/emruz-kits-mcp.md).

export interface KitOffer {
  pack: string;
  name: string;
  summary: string;
  covers: string[];
  /** USD, whole dollars. lifetime: the founder lifetime (all-kits bundle only, #138). Every kit costs the same (#164). */
  prices: { once: number; month: number; year: number; lifetime?: number };
}

export const kitOffers: KitOffer[] = [
  {
    pack: 'release',
    name: 'Release Kit',
    summary: 'Check every release before it ships: tests, security, compliance and launch steps.',
    covers: ['Testing for web and desktop apps', 'Security reviews against OWASP Top 10, ASVS 5.0 and the OWASP API and Desktop App Security Top 10s', 'Legal, privacy and AI disclosure checks', 'Terms review for subscriptions, auto-renewal, refunds, reservations, lifetime plans and bundles', 'Answers to legal questions from public sources, with grey areas left for a lawyer', 'Repo protections and launch readiness'],
    prices: { once: 79, month: 10, year: 99 },
  },
  {
    pack: 'founder',
    name: 'Founder Kit',
    summary: 'Validate a business idea and price it, B2B, B2C or mixed, from a short survey to a business plan with a verdict.',
    covers: ['Ideal customer and buying committee', 'Competitor map with sources', 'Pricing, offer and pilot design', 'Unit economics and business plan'],
    prices: { once: 79, month: 10, year: 99 },
  },
  {
    pack: 'marketing',
    name: 'Marketing Kit',
    summary: "Define a brand and write on-brand copy and customer decks, checked before they go out.",
    covers: ['Brand colors, fonts and logo from a website', 'Brand identity, voice and style guide', 'Copy review and brand audit', 'Customer decks from claims to rendered QA'],
    prices: { once: 79, month: 10, year: 99 },
  },
  {
    pack: 'product',
    name: 'Product Kit',
    summary: 'Plan, design and decide on evidence: product requirements and roadmaps, UX reviews, sourced technical research, cloud hosting assessments and an AI architecture panel.',
    covers: ['Personas, requirements, priorities and roadmaps', 'UX intent, reviews, forms, states and design system', 'Sourced research on technical options and vendors', 'Cloud hosting assessment: environment discovery, performance baseline, cost model and panel', 'AI architecture panel with decisions recorded as ADRs'],
    prices: { once: 79, month: 10, year: 99 },
  },
  {
    pack: 'all',
    name: 'Kit Pass',
    summary: 'Every kit, including packs added later.',
    covers: ['Release, Founder, Marketing and Product Kits', 'Packs added later, at no extra cost', 'Less than buying each kit on its own'],
    prices: { once: 199, month: 25, year: 249, lifetime: 699 },
  },
];

/**
 * What the kits are called on the site (#115). The final name is still open, so pages
 * read it from here instead of typing it.
 */
export const KITS_NAME = 'Emruz kits';
export const KITS_SUMMARY = 'Claude skills that test your work, review its security and check it before it ships. Start with the Free Kit: 2 to 3 skills from every kit.';

/**
 * The bundle of every kit (#139). The first mention on a page and at checkout uses the full
 * name; later mentions can say Kit Pass.
 */
export const KIT_PASS_NAME = 'Emruz Kit Pass';
export const KIT_PASS_TAGLINE = 'Every kit, including packs added later.';
/** Under buy-once and lifetime prices of the Kit Pass. */
export const KIT_PASS_ONCE_NOTE = 'Buy once, keeps working.';

/** Every purchase (#164): one-time, lifetime and the first payment of a subscription. Shown on /kits and at checkout. */
export const KITS_GUARANTEE = '14-day money-back guarantee: not satisfied, full refund within 14 days of buying.';

/**
 * Founder lifetime terms (#164, emruz-kits#101), shown on /kits and at checkout before payment.
 * The terms page (#kits-lifetime) says the same in full.
 */
export function lifetimeTerms(apps: number): string[] {
  return [
    'Every kit, including packs added later.',
    `For one person, with up to ${apps} connected ${apps === 1 ? 'app' : 'apps'} at a time.`,
    'Support by email and the website, on a best-effort basis.',
    'If Emruz stops offering the kits, you keep running what you have and support ends. No refund at end of life.',
  ];
}

/**
 * Shown beside the Stripe pay button (#164): for a lifetime, the place hold and the lifetime terms,
 * so they are read before payment; then the guarantee. Stripe allows 1,200 characters.
 */
export function checkoutText(plan: string, hold: string | null, apps: number): string {
  const parts = plan === 'lifetime' ? [...(hold ? [hold] : []), 'Founder lifetime:', ...lifetimeTerms(apps)] : [];
  return [...parts, KITS_GUARANTEE].join(' ');
}

/**
 * The free skills of every pack, with an account (#139). Always capitalized. Which skills are
 * free comes from emruz-kits access.yml through the release manifest, never from this file.
 */
export const FREE_KIT_NAME = 'Free Kit';
export const FREE_KIT_SUMMARY = '2 to 3 skills from every kit, free with an account.';

/**
 * Kit Pass price rule (#139): about 60% of the sum of the pack prices for the same plan.
 * Re-check when a pack is added or a price changes; tests/kits-pass.test.mts checks it.
 */
export const KIT_PASS_SHARE = 0.6;
export const KIT_PASS_TOLERANCE = 0.05;

/** Name of the MCP server in the apps people connect (Claude Code, others). */
export const MCP_SERVER_NAME = 'emruz-kits';

/** What to paste into each app to connect the kits (#115). */
export function kitsConnect(siteUrl: string) {
  const url = `${siteUrl}/api/mcp`;
  return { url, claudeCode: `claude mcp add --transport http ${MCP_SERVER_NAME} ${url}` };
}

export type KitPlanName = 'once' | 'month' | 'year' | 'lifetime';

/** Visible name of a buy or subscribe button, unique for every kit and plan (#115). */
export function buyLabel(offer: Pick<KitOffer, 'pack' | 'name'>, plan: KitPlanName): string {
  const n = offer.pack === BUNDLE_PACK ? KIT_PASS_NAME : offer.name;
  switch (plan) {
    case 'once': return `Buy ${n}`;
    case 'month': return `Subscribe to ${n} monthly`;
    case 'year': return `Subscribe to ${n} yearly`;
    case 'lifetime': return `Buy ${n} with lifetime updates`;
  }
}

/** The Release Kit leads /kits; the others are sold as add-ons, with the all-kits bundle after (#71). */
export const LEAD_PACK = 'release';
export const BUNDLE_PACK = 'all';

/**
 * Published results from customers outside Emruz (#71). The results section on /kits stays
 * hidden while this is empty. Add a result only once the customer has published it or
 * approved it in writing, with a link to where it is published. No placeholder claims.
 */
export interface KitResult {
  customer: string;
  pack: string;
  /** What changed for them, in their words or approved by them. */
  outcome: string;
  /** Where the customer published or approved it (https). */
  source: string;
}

export const kitResults: KitResult[] = [];
