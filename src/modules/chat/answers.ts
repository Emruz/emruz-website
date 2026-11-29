import 'server-only';
import { chatHost, db, renderMarkdown, signInHref } from './host';
import { DRAFT } from './kb-core';
import { matchMode, withMeaning, type MatchMode } from './meaning-store';
import { currentVersion } from './kb-store';
import { bestSimilarity, byWeightedMatch, groupWeights, questionSimilarity, queryWords, anyOf, offerActions, chooseAnswer, queryGroups, synonymIndex, type Audience, type OfferedAction, type Synonyms } from './core';

/**
 * Chat bot answers (#93), from the knowledge base (#98): the entries of the version the site
 * serves (the newest emruz-kb release, or the held one) that are for the website, plus page text.
 * Admins can ask the 'draft' version to try changes before publishing.
 */

/** Which knowledge base version to answer from: the served one by default, or the draft. */
export async function chatVersion(draft = false): Promise<string | null> {
  return draft ? DRAFT : currentVersion();
}

// ---------- Audience ----------


/** The current visitor, from the host site: their account (null when signed out or viewed as someone) and audiences. */
export const chatVisitor = () => chatHost().visitor();

export const chatAudiences = async () => (await chatVisitor()).audiences;

// ---------- Synonyms ----------

const SYN_TTL_MS = 60_000;
const synCache = new Map<string, { at: number; index: Synonyms }>();

/** The synonyms of a knowledge base version (synonyms.txt in emruz-kb). */
export async function synonyms(version: string | null): Promise<Synonyms> {
  if (!version) return new Map();
  const hit = synCache.get(version);
  if (hit && Date.now() - hit.at < SYN_TTL_MS) return hit.index;
  const [r] = await db()<{ synonyms: { term: string; synonyms: string[] }[] }[]>`select synonyms from kb_versions where version = ${version}`;
  const index = synonymIndex(r?.synonyms ?? []);
  synCache.set(version, { at: Date.now(), index });
  return index;
}

// ---------- Search and answers ----------

export interface FaqHit {
  key: string;
  question: string;
  also?: string[];
  answer: string;
  source_path: string | null;
  actions: string[];
  hits: number;
  exact?: number;
  matched?: number[];
  exactMatched?: number[];
  rank: number;
}

export interface PageHit {
  path: string;
  title: string;
  snippet: string;
  hits: number;
  exact?: number;
  matched?: number[];
  exactMatched?: number[];
  rank: number;
}

export interface RelatedQuestion {
  key: string;
  question: string;
}

export type ChatAnswer =
  | { kind: 'faq'; key: string; question: string; html: string; href: string | null; actions: OfferedAction[]; confidence: number }
  | { kind: 'page'; path: string; title: string; snippet: string; confidence: number }
  | { kind: 'none'; confidence: number };

export interface ChatReply {
  answer: ChatAnswer;
  related: RelatedQuestion[];
}

export interface Asker {
  audiences: Audience[];
  signedIn: boolean;
  /** Knowledge base version to answer from; null when none is published yet (pages only). */
  version: string | null;
  /** Words only, for comparing in an evaluation (#104). */
  mode?: MatchMode;
}

const faqAnswer = (f: Pick<FaqHit, 'key' | 'question' | 'answer' | 'source_path' | 'actions'>, confidence: number, who: Asker): ChatAnswer => ({
  kind: 'faq',
  key: f.key,
  question: f.question,
  html: renderMarkdown(f.answer),
  href: f.source_path,
  actions: offerActions(f.actions, who, signInHref),
  confidence,
});

/** Answer a visitor's question from the knowledge base entries and pages they may see. */
/** An answer: word matching, checked and widened by meaning (#104) when the model is here. */
export async function ask(q: string, who: Asker): Promise<ChatReply> {
  const words = await askWords(q, who);
  if (matchMode(who.mode) === 'words' || !who.version) return words;
  const allowed = new Set(
    (
      await db()<{ key: string }[]>`
        select key from kb_entries where version = ${who.version} and 'website' = any(products) and audience && ${who.audiences}::text[]`
    ).map((r) => r.key),
  );
  return withMeaning(q, words, { table: 'kb', kb: null, version: who.version }, (k) => allowed.has(k), (k) => faqByKey(k, who));
}

/** Word matching alone (#93, #99, #100). */
export async function askWords(q: string, who: Asker): Promise<ChatReply> {
  const { audiences, version } = who;
  const groups = queryGroups(q, await synonyms(version));
  if (!groups.length) return { answer: { kind: 'none', confidence: 0 }, related: [] };
  // The question's own words, one per group, to tell exact matches from synonym ones (#99)
  const plain = queryWords(q);
  const sql = db();
  const orQuery = anyOf(groups);
  const [{ words }] = await sql<{ words: number }[]>`
    select count(*)::int as words from unnest(${groups}::text[]) g where numnode(to_tsquery('english', g)) > 0`;
  if (!words) return { answer: { kind: 'none', confidence: 0 }, related: [] };
  const scope = sql`f.version = ${version ?? ''} and 'website' = any(f.products) and f.audience && ${audiences}::text[]`;
  // How common each word is among the entries this visitor can see, and among pages (#100)
  const [stats] = await sql<{ df: number[]; live: boolean[]; total: number; pdf: number[]; ptotal: number }[]>`
    select
      array(select (select count(*)::int from kb_entries f where ${scope} and f.search @@ to_tsquery('english', t.g)) from unnest(${groups}::text[]) with ordinality t(g, i) order by t.i) as df,
      array(select numnode(to_tsquery('english', t.g)) > 0 from unnest(${groups}::text[]) with ordinality t(g, i) order by t.i) as live,
      (select count(*)::int from kb_entries f where ${scope}) as total,
      array(select (select count(*)::int from chat_pages p where p.search @@ to_tsquery('english', t.g)) from unnest(${groups}::text[]) with ordinality t(g, i) order by t.i) as pdf,
      (select count(*)::int from chat_pages) as ptotal`;
  const weights = { faqs: groupWeights(stats.df, stats.total, stats.live), pages: groupWeights(stats.pdf, stats.ptotal, stats.live) };
  const faqs = (
    await sql<FaqHit[]>`
      select f.key, f.question, f.also, f.answer, f.source_path, f.actions, f.sort, ts_rank_cd(f.search, q)::float8 as rank,
        (select count(*)::int from unnest(${groups}::text[]) g where f.search @@ to_tsquery('english', g)) as hits,
        (select count(*)::int from unnest(${plain}::text[]) w where f.search @@ to_tsquery('english', w)) as exact,
        array(select (t.i - 1)::int from unnest(${groups}::text[]) with ordinality t(g, i) where f.search @@ to_tsquery('english', t.g)) as matched,
        array(select (t.i - 1)::int from unnest(${plain}::text[]) with ordinality t(w, i) where f.search @@ to_tsquery('english', t.w)) as "exactMatched"
      from kb_entries f, to_tsquery('english', ${orQuery}) q
      where ${scope} and f.search @@ q
      order by hits desc, rank desc, f.sort, f.key
      limit 15`
  )
    .map((f) => ({ ...f, similar: bestSimilarity(q, f.question, f.also) }))
    .sort(byWeightedMatch(weights.faqs))
    .slice(0, 5);
  const pages = (
    await sql<PageHit[]>`
      select m.path, m.title, m.rank, m.hits, m.exact, m.matched, m."exactMatched",
        ts_headline('english', m.body, q, 'MaxWords=35, MinWords=15, MaxFragments=1, StartSel="", StopSel=""') as snippet
      from (
        select p.path, p.title, p.body, ts_rank_cd(p.search, q)::float8 as rank,
          (select count(*)::int from unnest(${groups}::text[]) g where p.search @@ to_tsquery('english', g)) as hits,
          (select count(*)::int from unnest(${plain}::text[]) w where p.search @@ to_tsquery('english', w)) as exact,
          array(select (t.i - 1)::int from unnest(${groups}::text[]) with ordinality t(g, i) where p.search @@ to_tsquery('english', t.g)) as matched,
          array(select (t.i - 1)::int from unnest(${plain}::text[]) with ordinality t(w, i) where p.search @@ to_tsquery('english', t.w)) as "exactMatched"
        from chat_pages p, to_tsquery('english', ${orQuery}) q
        where p.search @@ q
        order by hits desc, rank desc, p.path
        limit 10
      ) m, to_tsquery('english', ${orQuery}) q`
  )
    .map((p) => ({ ...p, similar: questionSimilarity(q, p.title) }))
    .sort(byWeightedMatch(weights.pages))
    .slice(0, 3);
  const choice = chooseAnswer(faqs, pages, words, weights);
  const shownKey = choice.kind === 'faq' ? choice.faq.key : null;
  const related = faqs
    .filter((f) => f.key !== shownKey)
    .slice(0, 3)
    .map((f) => ({ key: f.key, question: f.question }));
  if (choice.kind === 'faq') return { answer: faqAnswer(choice.faq, choice.confidence, who), related };
  if (choice.kind === 'page') {
    const p = choice.page;
    return { answer: { kind: 'page', path: p.path, title: p.title, snippet: p.snippet, confidence: choice.confidence }, related };
  }
  return { answer: { kind: 'none', confidence: choice.confidence }, related };
}

/** One FAQ by key, when the visitor may see it (a suggested question was picked). */
export async function faqByKey(key: string, who: Asker): Promise<ChatReply | null> {
  const { audiences, version } = who;
  const [f] = await db()<FaqHit[]>`
    select key, question, answer, source_path, actions from kb_entries
    where version = ${version ?? ''} and key = ${key} and 'website' = any(products) and audience && ${audiences}::text[]`;
  return f ? { answer: faqAnswer(f, 1, who), related: [] } : null;
}

/** Starting questions for the visitor's audiences. */
export async function featuredQuestions(audiences: Audience[], version: string | null, limit = 4): Promise<RelatedQuestion[]> {
  if (!version) return [];
  // Questions for a narrower audience first, so signed-in people see what's specific to them
  return db()<RelatedQuestion[]>`
    select key, question from kb_entries
    where version = ${version} and featured and 'website' = any(products) and audience && ${audiences}::text[]
    order by 'public' = any(audience), sort, key
    limit ${limit}`;
}
