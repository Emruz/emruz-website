// Chat bot (#93): FAQ entries, query building, audiences and answer choice. The entries live in
// Emruz/emruz-kb (#98). Pure: no database or network, so tests load it directly.
import 'server-only';
import crypto from 'node:crypto';

export const AUDIENCES = ['public', 'customer', 'partner', 'staff', 'admin'] as const;
export type Audience = (typeof AUDIENCES)[number];

/** Where a knowledge base entry is used (#98): the website chat, Motiv, Motiv Brain. */
export const PRODUCTS = ['website', 'motiv', 'motiv-brain'] as const;
export type Product = (typeof PRODUCTS)[number];

export const MAX_QUESTION = 300;
export const MAX_ANSWER = 800;
export const MAX_TAGS = 20;
/** Other phrasings per entry (#100). */
export const MAX_ALSO = 10;
export const MAX_ACTIONS = 5;
/** Longest question a visitor can type. */
export const MAX_QUERY = 300;
/** Words of a visitor's question that are searched. */
export const MAX_QUERY_WORDS = 12;

const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;
const WORD = /^[a-z0-9]{2,40}$/;
/** Internal links only: a path, optionally with a query or #section. */
const SOURCE = /^\/[A-Za-z0-9/_#?=&.-]*$/;
const ACTION = /^[a-z][a-z0-9-]{0,39}(:\/[A-Za-z0-9/_#?=&.-]*)?$/;

export interface Faq {
  key: string;
  question: string;
  /** Other ways people ask it (#100), matched like the question. */
  also: string[];
  /** Markdown, kept short. */
  answer: string;
  audience: Audience[];
  /** Page the answer comes from, e.g. /motiv#plans. */
  source: string | null;
  tags: string[];
  /** Offered after the answer (#95), e.g. motiv-pricing or page:/kits. */
  actions: string[];
  /** Offered as a starting question when the chat opens. */
  featured: boolean;
  /** Lower first among featured questions. */
  sort: number;
  /** Where it is used (#98). Website only by default. */
  products: Product[];
}

// ---------- FAQ files ----------

/**
 * Frontmatter between --- lines: `name: value` per line. A value in [brackets] is a list,
 * true/false are booleans, whole numbers are numbers, quotes around a value are removed.
 */
export function parseFrontmatter(text: string): { data: Record<string, unknown>; body: string } | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text.replace(/^﻿/, ''));
  if (!m) return null;
  const data: Record<string, unknown> = Object.create(null);
  for (const raw of m[1].split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 1) return null;
    const name = line.slice(0, i).trim();
    if (!/^[a-z_]+$/.test(name)) return null;
    data[name] = parseValue(line.slice(i + 1).trim());
  }
  return { data, body: m[2].trim() };
}

const unquote = (v: string) => (/^(['"]).*\1$/.test(v) ? v.slice(1, -1) : v);

function parseValue(v: string): unknown {
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim();
    return inner ? inner.split(',').map((s) => unquote(s.trim())).filter(Boolean) : [];
  }
  if (v === 'true' || v === 'false') return v === 'true';
  if (/^-?\d{1,6}$/.test(v)) return Number(v);
  return unquote(v);
}

const strList = (v: unknown): string[] | null =>
  v === undefined ? [] : Array.isArray(v) && v.every((s) => typeof s === 'string') ? (v as string[]) : typeof v === 'string' ? [v] : null;

export type FaqCheck = { ok: true; faq: Faq } | { ok: false; problem: string };

/** Check one FAQ, from a file or the admin form. */
export function checkFaq(input: {
  key: unknown;
  question: unknown;
  also?: unknown;
  answer: unknown;
  audience?: unknown;
  source?: unknown;
  tags?: unknown;
  actions?: unknown;
  featured?: unknown;
  sort?: unknown;
  products?: unknown;
}): FaqCheck {
  const bad = (problem: string): FaqCheck => ({ ok: false, problem });
  const key = typeof input.key === 'string' ? input.key.trim() : '';
  if (!KEY.test(key)) return bad('key must be lowercase letters, numbers and dashes (up to 80).');
  const question = typeof input.question === 'string' ? input.question.replace(/\s+/g, ' ').trim() : '';
  if (!question || question.length > MAX_QUESTION) return bad(`question is required, up to ${MAX_QUESTION} characters.`);
  // Other phrasings: a list, or one line with " | " between them
  const rawAlso = typeof input.also === 'string' ? input.also.split('|') : strList(input.also);
  if (!rawAlso) return bad('also must be other ways to ask it, separated by |.');
  const also = [...new Set(rawAlso.map((a) => a.replace(/\s+/g, ' ').trim()).filter((a) => a && a.toLowerCase() !== question.toLowerCase()))];
  if (also.length > MAX_ALSO || also.some((a) => a.length > MAX_QUESTION || a.includes('|'))) {
    return bad(`also must be up to ${MAX_ALSO} other ways to ask it, each up to ${MAX_QUESTION} characters.`);
  }
  const answer = typeof input.answer === 'string' ? input.answer.trim() : '';
  if (!answer || answer.length > MAX_ANSWER) return bad(`answer is required, up to ${MAX_ANSWER} characters. Keep it short and link the page.`);
  if (answer.includes(EXPORT_MARK)) return bad(`answer can't contain ${EXPORT_MARK}.`);
  const audience = strList(input.audience ?? ['public']);
  if (!audience?.length || !audience.every((a) => (AUDIENCES as readonly string[]).includes(a))) {
    return bad(`audience must be one or more of ${AUDIENCES.join(', ')}.`);
  }
  let source: string | null = null;
  if (input.source !== undefined && input.source !== null && input.source !== '') {
    if (typeof input.source !== 'string' || !SOURCE.test(input.source) || input.source.startsWith('//') || input.source.length > 200) {
      return bad('source must be a page on this site, like /motiv#plans.');
    }
    source = input.source;
  }
  const tags = strList(input.tags)?.map((t) => t.toLowerCase());
  if (!tags || tags.length > MAX_TAGS || !tags.every((t) => WORD.test(t))) return bad(`tags must be up to ${MAX_TAGS} single words.`);
  const actions = strList(input.actions);
  if (!actions || actions.length > MAX_ACTIONS || !actions.every((a) => ACTION.test(a))) return bad(`actions must be up to ${MAX_ACTIONS} action names.`);
  const unknownAction = actions.find((a) => !isKnownAction(a));
  if (unknownAction) return bad(`unknown action "${unknownAction}". Use ${Object.keys(ACTIONS).join(', ')} or page:/path.`);
  const featured = input.featured === undefined ? false : input.featured;
  if (typeof featured !== 'boolean') return bad('featured must be true or false.');
  const sort = input.sort === undefined ? 100 : input.sort;
  if (typeof sort !== 'number' || !Number.isInteger(sort) || sort < 0 || sort > 10000) return bad('sort must be a whole number from 0 to 10000.');
  const products = strList(input.products ?? ['website']);
  if (!products?.length || !products.every((p) => (PRODUCTS as readonly string[]).includes(p))) {
    return bad(`products must be one or more of ${PRODUCTS.join(', ')}.`);
  }
  return {
    ok: true,
    faq: {
      key, question, also, answer, audience: [...new Set(audience)] as Audience[], source, tags: [...new Set(tags)], actions, featured, sort,
      products: PRODUCTS.filter((p) => products.includes(p)),
    },
  };
}

const FRONTMATTER = ['key', 'question', 'also', 'audience', 'source', 'tags', 'actions', 'featured', 'sort', 'products'];

/** One FAQ file. The file name (without .md) must be its key, so keys stay stable. */
export function parseFaqFile(name: string, text: string): FaqCheck {
  const parsed = parseFrontmatter(text);
  if (!parsed) return { ok: false, problem: `${name}: frontmatter is missing or not "name: value" lines.` };
  const d = parsed.data;
  const unknown = Object.keys(d).find((k) => !FRONTMATTER.includes(k));
  if (unknown) return { ok: false, problem: `${name}: unknown field "${unknown}".` };
  const r = checkFaq({
    key: d.key, question: d.question, also: d.also, answer: parsed.body, audience: d.audience, source: d.source,
    tags: d.tags, actions: d.actions, featured: d.featured, sort: d.sort, products: d.products,
  });
  if (!r.ok) return { ok: false, problem: `${name}: ${r.problem}` };
  if (`${r.faq.key}.md` !== name) return { ok: false, problem: `${name}: file name must be ${r.faq.key}.md.` };
  return r;
}

/** Stable hash of an FAQ's content, to tell versions of it apart. */
export function faqHash(f: Faq): string {
  const v: unknown[] = [f.key, f.question, f.answer, [...f.audience].sort(), f.source, f.tags, f.actions, f.featured, f.sort, f.products];
  // Only when set, so entries without other phrasings keep their hash (#100)
  if (f.also?.length) v.push(f.also);
  return crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 32);
}

// ---------- Audiences ----------

/** Who may see what: everyone public, signed-in people customer, plus partner, staff and admin by role. */
export function audiencesFor(who: { signedIn: boolean; partner?: boolean; staff?: boolean; admin?: boolean }): Audience[] {
  if (who.admin) return [...AUDIENCES];
  const out: Audience[] = ['public'];
  if (who.signedIn) out.push('customer');
  if (who.partner) out.push('partner');
  if (who.staff) out.push('staff');
  return out;
}

export const canSee = (faqAudience: readonly string[], audiences: readonly string[]) => faqAudience.some((a) => audiences.includes(a));

// ---------- Queries ----------

/** Lowercase words of a question, accents removed, up to MAX_QUERY_WORDS, no repeats. */
export function queryWords(q: string): string[] {
  const words = q
    .slice(0, MAX_QUERY)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/sign[\s-]+in|log[\s-]+in/g, 'signin')
    .split(/[^a-z0-9]+/)
    .filter((w) => WORD.test(w));
  return [...new Set(words)].slice(0, MAX_QUERY_WORDS);
}

export type Synonyms = Map<string, string[]>;

/** Synonym rows to a lookup: every word in a row maps to the whole row. */
export function synonymIndex(rows: { term: string; synonyms: string[] }[]): Synonyms {
  const index: Synonyms = new Map();
  for (const r of rows) {
    const all = [r.term, ...r.synonyms].map((w) => w.toLowerCase()).filter((w) => WORD.test(w));
    for (const w of all) index.set(w, [...new Set([...(index.get(w) ?? []), ...all])]);
  }
  return index;
}

/**
 * One tsquery group per question word: the word or any of its synonyms, e.g. "(cost | price)".
 * Words are [a-z0-9] only, so the groups are safe to pass to to_tsquery.
 */
export function queryGroups(q: string, synonyms: Synonyms = new Map()): string[] {
  return queryWords(q).map((w) => {
    const alts = [...new Set([w, ...(synonyms.get(w) ?? [])])].slice(0, 20);
    return alts.length === 1 ? alts[0] : `(${alts.join(' | ')})`;
  });
}

/** Any group matches. */
export const anyOf = (groups: string[]) => groups.join(' | ');

// ---------- Answer choice ----------

export interface Hit {
  /** Question groups this FAQ or page matched, as the word itself or through synonyms. */
  hits: number;
  /** Question words it matched as the word itself (#99). Left out, every hit counts as exact. */
  exact?: number;
  rank: number;
  /** Which groups matched, by position (#100); with weights, coverage counts rare words more. */
  matched?: number[];
  /** Which question words matched as themselves, by position. */
  exactMatched?: number[];
  /** How closely the entry's question (or page title) reads like the visitor's, 0 to 1 (#100). */
  similar?: number;
}

/** Word overlap between the visitor's question and an entry's question, stop words included (#100). */
export function questionSimilarity(a: string, b: string): number {
  const words = (s: string) => new Set(s.toLowerCase().normalize('NFKD').split(/[^a-z0-9]+/).filter(Boolean));
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both);
}

/** The closest of an entry's question and its other phrasings (#100). */
export const bestSimilarity = (q: string, question: string, also: string[] | null | undefined) =>
  Math.max(questionSimilarity(q, question), ...(also ?? []).map((a) => questionSimilarity(q, a)));

/** A word matched only through a synonym counts this much (#99): a synonym row is a topic, not the same word. */
export const SYNONYM_WEIGHT = 0.5;

/** Matched words, with synonym-only matches counted at SYNONYM_WEIGHT. */
export function matchScore(h: Hit): number {
  const exact = Math.min(h.exact ?? h.hits, h.hits);
  return exact + SYNONYM_WEIGHT * (h.hits - exact);
}

/**
 * How much each question word counts (#100), from how many entries (or pages) it appears in:
 * a word in nearly every entry ("product" in a product's knowledge base) says little about
 * which one fits; a word in none ("many") says a lot, and leaving it unmatched should cost the
 * answer. `df[i]` entries of `total` match group i; stop-word groups (`live[i]` false) count 0.
 */
export function groupWeights(df: number[], total: number, live: boolean[]): number[] {
  return df.map((d, i) => (live[i] ? Math.max(0.1, Math.log((total + 1) / (d + 0.5))) : 0));
}

/** Weighted share of the question's words an entry matched: exact words fully, synonym-only at SYNONYM_WEIGHT. */
export function weightedCoverage(h: Hit, weights: number[]): number {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return 0;
  const exact = new Set(h.exactMatched ?? []);
  const matched = new Set(h.matched ?? []);
  let got = 0;
  weights.forEach((w, i) => {
    if (exact.has(i)) got += w;
    else if (matched.has(i)) got += SYNONYM_WEIGHT * w;
  });
  return Math.min(1, got / sum);
}

/** The share of a question that must match before the bot answers outright, whatever the rank (#100). */
export const MIN_COVERAGE = 0.6;

/**
 * Confidence from 0 to 1: mostly how much of the question matched, a little from the text rank.
 * With weights, rare words count more (#100); without, every word counts the same. Rank never
 * lifts a weak match over the line: below MIN_COVERAGE, or with no word matched as itself
 * (#99), confidence stays under ANSWER_AT and the bot offers close matches instead.
 */
export function confidence(h: Hit, words: number, weights?: number[]): number {
  if (words <= 0) return 0;
  const coverage = weights && h.matched ? weightedCoverage(h, weights) : Math.min(1, matchScore(h) / words);
  const c = Math.round((0.85 * coverage + 0.15 * Math.min(1, h.rank / 0.5)) * 100) / 100;
  return h.exact === 0 || coverage < MIN_COVERAGE ? Math.min(c, NO_EXACT_CAP) : c;
}

/** At or above this, the bot answers. Below it, it says it isn't sure and offers close matches. */
export const ANSWER_AT = 0.5;
/** The most confidence a weak match gets. */
export const NO_EXACT_CAP = 0.45;

/** Best first: weighted match, then rank (the SQL orders the same way). */
export const byMatch = (a: Hit, b: Hit) => matchScore(b) - matchScore(a) || b.rank - a.rank;

/** Coverage this close counts as the same. */
const SAME_COVERAGE = 0.05;

/** Best first by weighted coverage, then the entry whose question reads most like the visitor's, then rank (#100). */
export const byWeightedMatch = (weights: number[]) => (a: Hit, b: Hit) => {
  const d = weightedCoverage(b, weights) - weightedCoverage(a, weights);
  if (Math.abs(d) >= SAME_COVERAGE) return d;
  return (b.similar ?? 0) - (a.similar ?? 0) || b.rank - a.rank;
};

/**
 * Two entries too close to tell apart (#100): about the same coverage and rank. The bot then
 * asks "Did you mean" with both rather than picking one.
 */
export function tooClose(a: Hit, b: Hit | undefined, weights?: number[]): boolean {
  if (!b) return false;
  const ca = weights && a.matched ? weightedCoverage(a, weights) : matchScore(a);
  const cb = weights && b.matched ? weightedCoverage(b, weights) : matchScore(b);
  const scale = weights ? 1 : Math.max(1, ca);
  // An entry whose question reads like the visitor's settles it ("what is motiv" and "What is Motiv?")
  if (Math.abs((a.similar ?? 0) - (b.similar ?? 0)) >= 0.2) return false;
  return Math.abs(ca - cb) / scale < SAME_COVERAGE && b.rank >= 0.8 * a.rank;
}

export type Choice<F, P> = { kind: 'faq'; faq: F; confidence: number } | { kind: 'page'; page: P; confidence: number } | { kind: 'none'; confidence: number; ambiguous?: boolean };

/**
 * The answer: the best FAQ or page at or above ANSWER_AT, FAQs first on a tie. Lists must be
 * best first. When the two best FAQs are too close to call, no answer: the caller offers both.
 */
export function chooseAnswer<F extends Hit, P extends Hit>(faqs: F[], pages: P[], words: number, weights?: { faqs?: number[]; pages?: number[] }): Choice<F, P> {
  const f = faqs[0];
  const p = pages[0];
  const fc = f ? confidence(f, words, weights?.faqs) : 0;
  const pc = p ? confidence(p, words, weights?.pages) : 0;
  const fTie = !!f && fc >= ANSWER_AT && tooClose(f, faqs[1], weights?.faqs) && confidence(faqs[1], words, weights?.faqs) >= ANSWER_AT;
  if (f && fc >= ANSWER_AT && fc >= pc && !fTie) return { kind: 'faq', faq: f, confidence: fc };
  if (p && pc >= ANSWER_AT && !fTie) return { kind: 'page', page: p, confidence: pc };
  if (f && fc >= ANSWER_AT && !fTie) return { kind: 'faq', faq: f, confidence: fc };
  return { kind: 'none', confidence: Math.max(fc, pc), ...(fTie ? { ambiguous: true } : {}) };
}

// ---------- Page text ----------

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '-', ndash: '-', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: '...', middot: '·' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export const MAX_PAGE_TEXT = 20_000;

/** Title and the visible text of <main> from a page's HTML; scripts, styles and SVG removed. */
export function pageText(html: string): { title: string; body: string } {
  const title = decodeEntities((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim()).replace(/\s*\|\s*Emruz$/, '');
  const clean = html.replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(clean)?.[1] ?? '';
  const body = decodeEntities(
    main
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/dt|\/dd|\/tr)[^>]*>/gi, '. ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .replace(/(\s*\.\s*){2,}/g, '. ')
    .replace(/^[\s.]+/, '')
    .trim()
    .slice(0, MAX_PAGE_TEXT);
  return { title: title.slice(0, 200), body };
}

/** Paths from the sitemap's full URLs, keeping only plain site paths. */
export function sitemapPaths(urls: string[]): string[] {
  const out = new Set<string>();
  for (const u of urls) {
    try {
      const p = new URL(u).pathname.replace(/\/$/, '') || '/';
      if (/^\/[A-Za-z0-9/_.-]*$/.test(p)) out.add(p);
    } catch {
      /* skip */
    }
  }
  return [...out].sort();
}

// ---------- Logging (#94) ----------

/** Random per-browser ID linking a visitor's questions; set only with improvement consent. */
export const CHAT_SESSION_COOKIE = 'emruz_chat';
export const CHAT_SESSION_DAYS = 30;
/** Ratings, clicks and actions are accepted for this long after the question. */
export const EVENT_WINDOW_HOURS = 24;

export type ChatEvent =
  | { log: string; kind: 'rate'; rating: 1 | -1 }
  | { log: string; kind: 'click'; target: string }
  | { log: string; kind: 'action_accepted'; target: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A rating, click or accepted action from the widget, or null when it isn't valid. */
export function parseChatEvent(body: unknown): ChatEvent | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.log !== 'string' || !UUID.test(b.log)) return null;
  const log = b.log.toLowerCase();
  if (b.kind === 'rate') return b.rating === 1 || b.rating === -1 ? { log, kind: 'rate', rating: b.rating } : null;
  if (b.kind === 'click') {
    return typeof b.target === 'string' && SOURCE.test(b.target) && !b.target.startsWith('//') && b.target.length <= 200
      ? { log, kind: 'click', target: b.target }
      : null;
  }
  if (b.kind === 'action_accepted') {
    return typeof b.target === 'string' && ACTION.test(b.target) ? { log, kind: 'action_accepted', target: b.target } : null;
  }
  return null;
}

// ---------- Actions (#95) ----------

export interface ActionDef {
  /** Asked before anything happens: the visitor says yes or no. */
  prompt: string;
  /** Button text for yes. */
  label: string;
  href: string;
  /** Signed in only; signed-out visitors are offered sign-in that returns here. */
  signedIn?: boolean;
  /** Opens a form in the chat instead of following href (#96). */
  form?: 'call';
}

export const ACTIONS: Readonly<Record<string, ActionDef>> = {
  'self-assessment': { prompt: 'Want to start the free self-assessment?', label: 'Start the self-assessment', href: '/assessments/self' },
  'motiv-pricing': { prompt: 'Want to see the Motiv plans?', label: 'Open Motiv plans', href: '/motiv#plans' },
  'kits-pricing': { prompt: 'Want to see the kits prices?', label: 'Open kits prices', href: '/kits#pricing' },
  subscriptions: { prompt: 'Want to open your subscriptions?', label: 'Open my subscriptions', href: '/account#subscriptions', signedIn: true },
  'request-call': { prompt: 'Want us to call you?', label: 'Request a call', href: '/contact?topic=Call', form: 'call' },
};

/** True for a known action name, or page:/path to a page on this site. */
export function isKnownAction(a: string): boolean {
  if (Object.hasOwn(ACTIONS, a)) return true;
  if (!a.startsWith('page:')) return false;
  const p = a.slice(5);
  return SOURCE.test(p) && !p.startsWith('//') && p.length <= 200;
}

export interface OfferedAction {
  id: string;
  prompt: string;
  label: string;
  href: string;
  form?: 'call';
}

/**
 * The actions to offer this visitor, in order: unknown names are dropped, and signed-in
 * actions become a sign-in link that returns to the page for signed-out visitors.
 */
export function offerActions(actions: string[], who: { signedIn: boolean }, signIn: (next: string) => string): OfferedAction[] {
  const out: OfferedAction[] = [];
  for (const id of actions) {
    if (!isKnownAction(id) || out.some((o) => o.id === id)) continue;
    if (id.startsWith('page:')) {
      out.push({ id, prompt: 'Want me to take you to that page?', label: 'Take me there', href: id.slice(5) });
      continue;
    }
    const d = ACTIONS[id];
    if (d.signedIn && !who.signedIn) {
      out.push({ id, prompt: `${d.prompt.replace(/\?$/, '')}? Sign in first.`, label: 'Sign in', href: signIn(d.href) });
    } else {
      out.push({ id, prompt: d.prompt, label: d.label, href: d.href, ...(d.form ? { form: d.form } : {}) });
    }
  }
  return out.slice(0, MAX_ACTIONS);
}

// ---------- Leads and call requests (#96) ----------

export type LeadRoute = 'sales' | 'support' | 'contact';

/** What the visitor wants to talk about, and who gets it. Call requests always go to sales. */
export const LEAD_TOPICS: Readonly<Record<string, { label: string; route: LeadRoute }>> = {
  sales: { label: 'Services, assessments or a quote', route: 'sales' },
  motiv: { label: 'Motiv support', route: 'support' },
  kits: { label: 'Kits support', route: 'support' },
  other: { label: 'Something else', route: 'contact' },
};

export const CALL_WINDOWS: Readonly<Record<string, string>> = {
  morning: '9:00 to 12:00',
  midday: '12:00 to 15:00',
  afternoon: '15:00 to 18:00',
};

export const MAX_SLOTS = 3;
export const SLOT_DAYS_AHEAD = 60;
export const LEAD_UNCONFIRMED_DAYS = 7;
/** Days a second lead from the same address and site is answered like a success but not saved or sent (#160). */
export const LEAD_REPEAT_DAYS = 7;

export interface CallSlot {
  day: string;
  window: string;
}

export interface LeadInput {
  kind: 'lead' | 'call';
  name: string;
  email: string;
  company: string | null;
  topic: string;
  timeZone: string | null;
  slots: CallSlot[];
  note: string | null;
  log: string | null;
}

const LEAD_EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Trimmed text without control characters (line breaks kept only where asked), runs of spaces collapsed. */
const text = (v: unknown, max: number, lines = false) =>
  typeof v === 'string'
    ? v
        .replace(lines ? /\r\n?/g : /[\r\n]+/g, lines ? '\n' : ' ')
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ')
        .replace(/[ \t]{2,}/g, ' ')
        .trim()
        .slice(0, max)
    : '';

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The visitor's calendar day in their time zone, YYYY-MM-DD. */
export const dayIn = (tz: string, at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export type LeadCheck = { ok: true; lead: LeadInput } | { ok: false; error: string };

/** Check a lead or call request from the chat. Slots run from today to SLOT_DAYS_AHEAD days out, in the visitor's time zone. */
export function parseLead(body: unknown, now = new Date()): LeadCheck {
  const bad = (error: string): LeadCheck => ({ ok: false, error });
  if (!body || typeof body !== 'object') return bad('Something went wrong. Try again.');
  const b = body as Record<string, unknown>;
  const kind = b.kind === 'call' ? 'call' : b.kind === 'lead' ? 'lead' : null;
  if (!kind) return bad('Something went wrong. Try again.');
  const name = text(b.name, 120);
  if (!name) return bad('Enter your name.');
  const email = text(b.email, 254).toLowerCase();
  if (!LEAD_EMAIL.test(email)) return bad('Enter a valid email address.');
  const company = text(b.company, 160) || null;
  const topic = typeof b.topic === 'string' && Object.hasOwn(LEAD_TOPICS, b.topic) ? b.topic : null;
  if (!topic) return bad('Choose a topic.');
  const note = text(b.note, 1000, true) || null;
  const log = typeof b.log === 'string' && UUID.test(b.log) ? b.log.toLowerCase() : null;
  if (kind === 'lead') return { ok: true, lead: { kind, name, email, company, topic, timeZone: null, slots: [], note, log } };

  if (!isTimeZone(b.timeZone)) return bad('Choose your time zone.');
  const timeZone = b.timeZone;
  const raw = Array.isArray(b.slots) ? b.slots : [];
  const today = dayIn(timeZone, now);
  const last = addDays(today, SLOT_DAYS_AHEAD);
  const slots: CallSlot[] = [];
  for (const s of raw.slice(0, 10)) {
    if (!s || typeof s !== 'object') continue;
    const { day, window } = s as Record<string, unknown>;
    if (typeof day !== 'string' || !DAY_RE.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`)) || addDays(day, 0) !== day) continue;
    if (typeof window !== 'string' || !Object.hasOwn(CALL_WINDOWS, window)) continue;
    if (day < today || day > last) return bad(`Pick days from today to ${SLOT_DAYS_AHEAD} days out.`);
    if (!slots.some((x) => x.day === day && x.window === window)) slots.push({ day, window });
  }
  if (!slots.length) return bad('Pick at least one day and time.');
  if (slots.length > MAX_SLOTS) return bad(`Pick up to ${MAX_SLOTS} times.`);
  slots.sort((x, y) => (x.day + x.window).localeCompare(y.day + y.window));
  return { ok: true, lead: { kind, name, email, company, topic, timeZone, slots, note, log } };
}

/** Which address gets a confirmed lead. */
export function leadRoute(kind: 'lead' | 'call', topic: string): LeadRoute {
  if (kind === 'call') return 'sales';
  return LEAD_TOPICS[topic]?.route ?? 'contact';
}

export function routeAddress(route: LeadRoute, s: { salesTo: string; supportTo: string; contactTo: string }): string {
  return route === 'sales' ? s.salesTo : route === 'support' ? s.supportTo : s.contactTo;
}

/** The notification email for a confirmed lead. Plain text; values were checked by parseLead. */
export function leadEmail(l: Omit<LeadInput, 'log'>, extra: { question: string | null; adminUrl: string; site?: string | null }): { subject: string; text: string } {
  const what = l.kind === 'call' ? 'Call request' : 'Chat lead';
  const topic = LEAD_TOPICS[l.topic]?.label ?? l.topic;
  const lines = [
    `Name: ${l.name}`,
    `Email: ${l.email}`,
    `Company: ${l.company ?? '-'}`,
    `Topic: ${topic}`,
  ];
  if (l.kind === 'call') {
    lines.push(`Time zone: ${l.timeZone}`, 'Preferred times:', ...l.slots.map((s) => `  ${s.day}, ${CALL_WINDOWS[s.window]}`));
  }
  if (l.note) lines.push('', 'Note:', l.note);
  if (extra.site) lines.push(`Site: ${extra.site}`);
  if (extra.question) lines.push('', `Asked the chat: ${extra.question}`);
  lines.push('', 'The visitor confirmed their email. Reply to this email to reach them.', extra.adminUrl);
  return { subject: `${what}: ${topic} from ${l.name}`.slice(0, 200), text: lines.join('\n') };
}

// ---------- Export and import (#97) ----------

/** Separates FAQs in an export. Each FAQ after it is in the same format as a file in content/faq. */
export const EXPORT_MARK = '<!-- faq -->';

/** A value that reads back as the same string through parseFrontmatter. */
function fmValue(v: string): string {
  const plain = !/^\[.*\]$/.test(v) && v !== 'true' && v !== 'false' && !/^-?\d{1,6}$/.test(v) && !/^(['"]).*\1$/.test(v) && v === v.trim() && v !== '';
  if (plain) return v;
  return v.includes('"') ? `'${v}'` : `"${v}"`;
}

/** One FAQ as the text of its content/faq file. */
export function faqToMarkdown(f: Faq): string {
  const lines = [
    '---',
    `key: ${f.key}`,
    `question: ${fmValue(f.question)}`,
    ...(f.also.length ? [`also: ${fmValue(f.also.join(' | '))}`] : []),
    `audience: [${f.audience.join(', ')}]`,
    ...(f.source ? [`source: ${f.source}`] : []),
    ...(f.tags.length ? [`tags: [${f.tags.join(', ')}]`] : []),
    ...(f.actions.length ? [`actions: [${f.actions.join(', ')}]`] : []),
    ...(f.featured ? ['featured: true'] : []),
    ...(f.sort !== 100 ? [`sort: ${f.sort}`] : []),
    ...(f.products.length !== 1 || f.products[0] !== 'website' ? [`products: [${f.products.join(', ')}]`] : []),
    '---',
    f.answer,
    '',
  ];
  return lines.join('\n');
}

/** The whole FAQ as one Markdown file. */
export function exportFaqs(faqs: Faq[], note = ''): string {
  const head = `# Emruz FAQ export${note ? `\n\n${note}` : ''}\n\nEach FAQ follows a ${EXPORT_MARK} line, in the same format as a file in content/faq.\n`;
  return [head, ...[...faqs].sort((a, b) => a.key.localeCompare(b.key)).map((f) => `${EXPORT_MARK}\n${faqToMarkdown(f)}`)].join('\n');
}

export const MAX_IMPORT_BYTES = 1_000_000;
export const MAX_IMPORT_FAQS = 1000;

/** FAQs from an export, with a problem for each one that doesn't check out. */
export function parseFaqExport(text: string): { faqs: Faq[]; problems: string[] } {
  const faqs: Faq[] = [];
  const problems: string[] = [];
  if (text.length > MAX_IMPORT_BYTES) return { faqs, problems: ['The file is too large (1 MB at most).'] };
  const chunks = text.replace(/\r\n?/g, '\n').split(new RegExp(`^${EXPORT_MARK}$`, 'm')).slice(1);
  if (!chunks.length) return { faqs, problems: [`No FAQs found. Each one follows a ${EXPORT_MARK} line.`] };
  if (chunks.length > MAX_IMPORT_FAQS) return { faqs, problems: [`Too many FAQs (${MAX_IMPORT_FAQS} at most).`] };
  const seen = new Set<string>();
  chunks.forEach((chunk, i) => {
    const key = /^key:\s*(\S+)/m.exec(chunk)?.[1] ?? `faq ${i + 1}`;
    const r = parseFaqFile(`${key}.md`, chunk.trim() + '\n');
    if (!r.ok) problems.push(r.problem);
    else if (seen.has(r.faq.key)) problems.push(`${r.faq.key}: appears more than once.`);
    else {
      seen.add(r.faq.key);
      faqs.push(r.faq);
    }
  });
  return { faqs, problems };
}

export interface ImportPlan {
  add: Faq[];
  change: Faq[];
  same: string[];
}

/** What an import would do against the FAQs in the database (by key). */
export function planImport(imported: Faq[], current: Map<string, Faq>): ImportPlan {
  const plan: ImportPlan = { add: [], change: [], same: [] };
  for (const f of imported) {
    const now = current.get(f.key);
    if (!now) plan.add.push(f);
    else if (faqHash(now) !== faqHash(f)) plan.change.push(f);
    else plan.same.push(f.key);
  }
  return plan;
}

// ---------- Synonyms editing (#97) ----------

/** One line per row: "term: synonym, synonym". */
export const synonymsToText = (rows: { term: string; synonyms: string[] }[]) =>
  [...rows].sort((a, b) => a.term.localeCompare(b.term)).map((r) => `${r.term}: ${r.synonyms.join(', ')}`).join('\n');

export function parseSynonymsText(text: string): { ok: true; rows: { term: string; synonyms: string[] }[] } | { ok: false; error: string } {
  const rows: { term: string; synonyms: string[] }[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (lines.length > 500) return { ok: false, error: 'At most 500 lines.' };
  for (const [i, line] of lines.entries()) {
    const m = /^([^:]+):(.*)$/.exec(line);
    const term = m?.[1].trim().toLowerCase() ?? '';
    if (!m || !WORD.test(term)) return { ok: false, error: `Line ${i + 1}: start with one word and a colon, like "price: cost, pricing".` };
    if (rows.some((r) => r.term === term)) return { ok: false, error: `Line ${i + 1}: "${term}" is listed twice.` };
    const syns = [...new Set(m[2].split(',').map((w) => w.trim().toLowerCase()).filter(Boolean))].filter((w) => w !== term);
    const wrong = syns.find((w) => !WORD.test(w));
    if (wrong) return { ok: false, error: `Line ${i + 1}: "${wrong.slice(0, 40)}" is not one word (letters and numbers, 2 to 40).` };
    if (!syns.length || syns.length > 20) return { ok: false, error: `Line ${i + 1}: give 1 to 20 synonyms.` };
    rows.push({ term, synonyms: syns });
  }
  return { ok: true, rows };
}

// ---------- Review (#97) ----------

/** Below this, an answered question is listed as low confidence on the review page. */
export const LOW_CONFIDENCE = 0.7;
export const REVIEW_DAYS = 30;
