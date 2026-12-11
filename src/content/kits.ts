// Emruz kit packs and prices (#68). Prices must match the Stripe prices with
// lookup keys kits_<pack>_<plan> (see docs/emruz-kits-mcp.md).

export interface KitOffer {
  pack: string;
  name: string;
  summary: string;
  covers: string[];
  /** USD, whole dollars. lifetime: the founder lifetime (all-kits bundle only, #138). */
  prices: { once: number; upgrade: number; month: number; year: number; lifetime?: number };
}

export const kitOffers: KitOffer[] = [
  {
    pack: 'release',
    name: 'Release Kit',
    summary: 'Check every release before it ships: tests, security, compliance and launch steps.',
    covers: ['Testing for web and desktop apps', 'Security reviews against OWASP Top 10, ASVS 5.0 and the OWASP API and Desktop App Security Top 10s', 'Legal, privacy and AI disclosure checks', 'Repo protections and launch readiness'],
    prices: { once: 79, upgrade: 29, month: 10, year: 99 },
  },
  {
    pack: 'founder',
    name: 'Founder Kit',
    summary: 'Validate a B2B business and price it, from a short survey to a business plan with a verdict.',
    covers: ['Ideal customer and buying committee', 'Competitor map with sources', 'Pricing, offer and pilot design', 'Unit economics and business plan'],
    prices: { once: 79, upgrade: 29, month: 10, year: 99 },
  },
  {
    pack: 'marketing',
    name: 'Marketing Kit',
    summary: "Build on-brand customer decks from a customer's own website, checked before they go out.",
    covers: ['Brand colors, fonts and logo from a website', 'Facts gathered into a claims register', 'Storyline, template and slides', 'Rendered QA before delivery'],
    prices: { once: 49, upgrade: 19, month: 6, year: 59 },
  },
  {
    pack: 'product',
    name: 'Product Kit',
    summary: 'Make big technical decisions on evidence: sourced research, an AI architecture review panel and a launch-readiness check.',
    covers: ['Sourced evidence packs on technical options', 'AI architecture panel that records dissent and the best case for each option', 'Decisions recorded as architecture decision records (ADRs)', 'Launch-readiness scorecard before you ship'],
    prices: { once: 49, upgrade: 19, month: 6, year: 59 },
  },
  {
    pack: 'all',
    name: 'Kit Pass',
    summary: 'Every kit, including packs added later.',
    covers: ['Release, Founder, Marketing and Product Kits', 'Packs added later, at no extra cost', 'Less than buying each kit on its own'],
    prices: { once: 149, upgrade: 59, month: 19, year: 189, lifetime: 549 },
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

export type KitPlanName = 'once' | 'upgrade' | 'month' | 'year' | 'lifetime';

/** Visible name of a buy or subscribe button, unique for every kit and plan (#115). */
export function buyLabel(offer: Pick<KitOffer, 'pack' | 'name'>, plan: KitPlanName): string {
  const n = offer.pack === BUNDLE_PACK ? KIT_PASS_NAME : offer.name;
  switch (plan) {
    case 'once': return `Buy ${n}`;
    case 'upgrade': return `Upgrade ${n}`;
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
