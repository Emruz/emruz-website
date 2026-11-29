import 'server-only';
import { db, renderMarkdown } from './host';
import { anyOf, bestSimilarity, byWeightedMatch, groupWeights, chooseAnswer, queryGroups, queryWords, synonymIndex, synonymsToText, parseSynonymsText, type Synonyms } from './core';
import { DB_VERSION, nextDbVersion } from './routing';
import type { ChatReply, RelatedQuestion } from './answers';
import { matchMode, withMeaning, type MatchMode } from './meaning-store';

/**
 * Customer knowledge bases (#100), kept in the database: a 'draft' version admins edit and
 * numbered versions v1, v2... made by publishing it. Public entries only: no audiences, products
 * or actions, which are emruz.com's (emruz-kb on GitHub, kb-store.ts). Every query is by kb id,
 * so one organization never reads another's entries.
 */

export const DB_DRAFT = 'draft';

export interface DbEntry {
  key: string;
  question: string;
  also: string[];
  answer: string;
  source_path: string | null;
  tags: string[];
  featured: boolean;
  sort: number;
}

// ---------- Versions ----------

const TTL_MS = 30_000;
const liveCache = new Map<string, { at: number; version: string | null }>();

/** The version a customer knowledge base serves: its hold, or the newest published. */
export async function liveDbVersion(kb: string): Promise<string | null> {
  const hit = liveCache.get(kb);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.version;
  const [r] = await db()<{ version: string | null }[]>`
    select coalesce(
      (select k.hold from chat_kbs k join chat_kb_versions v on v.kb = k.id and v.version = k.hold where k.id = ${kb}),
      (select version from chat_kb_versions where kb = ${kb} and published_at is not null order by published_at desc, version desc limit 1)
    ) as version`;
  liveCache.set(kb, { at: Date.now(), version: r?.version ?? null });
  return r?.version ?? null;
}

export const clearLiveCache = (kb?: string) => (kb ? liveCache.delete(kb) : liveCache.clear());

/**
 * Make sure there is a draft. A new draft starts as a copy of the version served now (#102), so an
 * edit changes one entry instead of publishing a knowledge base with only that entry in it.
 */
export async function ensureDraft(kb: string) {
  await db().begin(async (tx) => {
    const made = await tx`insert into chat_kb_versions (kb, version) values (${kb}, ${DB_DRAFT}) on conflict (kb, version) do nothing returning kb`;
    if (!made.length) return;
    const [live] = await tx<{ version: string; synonyms: unknown }[]>`
      select v.version, v.synonyms from chat_kb_versions v left join chat_kbs k on k.id = v.kb
      where v.kb = ${kb} and v.published_at is not null
      order by (v.version = k.hold) desc, v.published_at desc, v.version desc limit 1`;
    if (!live) return;
    await tx`update chat_kb_versions set synonyms = ${tx.json(live.synonyms as never)} where kb = ${kb} and version = ${DB_DRAFT}`;
    await tx`insert into chat_kb_entries (kb, version, key, question, also, answer, source_path, tags, featured, sort, vecs)
      select kb, ${DB_DRAFT}, key, question, also, answer, source_path, tags, featured, sort, vecs from chat_kb_entries where kb = ${kb} and version = ${live.version}`;
  });
}

/** Add or change an entry in the draft. */
export async function saveDbEntry(kb: string, e: DbEntry) {
  await ensureDraft(kb);
  await db()`
    insert into chat_kb_entries (kb, version, key, question, also, answer, source_path, tags, featured, sort)
    values (${kb}, ${DB_DRAFT}, ${e.key}, ${e.question}, ${e.also}, ${e.answer}, ${e.source_path}, ${e.tags}, ${e.featured}, ${e.sort})
    on conflict (kb, version, key) do update set vecs = null, question = excluded.question, also = excluded.also, answer = excluded.answer,
      source_path = excluded.source_path, tags = excluded.tags, featured = excluded.featured, sort = excluded.sort`;
}

export async function removeDbEntry(kb: string, key: string): Promise<boolean> {
  const r = await db()`delete from chat_kb_entries where kb = ${kb} and version = ${DB_DRAFT} and key = ${key}`;
  return r.count > 0;
}

export async function saveDbSynonyms(kb: string, text: string) {
  await ensureDraft(kb);
  const r = parseSynonymsText(text);
  if (!r.ok) throw new Error(r.error);
  await db()`update chat_kb_versions set synonyms = ${db().json(r.rows as never)} where kb = ${kb} and version = ${DB_DRAFT}`;
  return synonymsToText(r.rows);
}

/** Copy the draft to the next version and serve it. */
export async function publishDb(kb: string, by: string): Promise<{ version: string; entries: number }> {
  const sql = db();
  const out = await sql.begin(async (tx) => {
    const [d] = await tx<{ synonyms: unknown }[]>`select synonyms from chat_kb_versions where kb = ${kb} and version = ${DB_DRAFT} for update`;
    if (!d) throw new Error('Nothing to publish: the draft is empty.');
    const done = await tx<{ version: string }[]>`select version from chat_kb_versions where kb = ${kb} and version <> ${DB_DRAFT}`;
    const version = nextDbVersion(done.map((r) => r.version));
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from chat_kb_entries where kb = ${kb} and version = ${DB_DRAFT}`;
    await tx`insert into chat_kb_versions (kb, version, published_at, published_by, entries, synonyms)
      values (${kb}, ${version}, now(), ${by}, ${n}, ${tx.json(d.synonyms as never)})`;
    await tx`insert into chat_kb_entries (kb, version, key, question, also, answer, source_path, tags, featured, sort, vecs)
      select kb, ${version}, key, question, also, answer, source_path, tags, featured, sort, vecs from chat_kb_entries where kb = ${kb} and version = ${DB_DRAFT}`;
    // Publishing serves the new version, so a hold no longer applies
    await tx`update chat_kbs set hold = null where id = ${kb}`;
    return { version, entries: n };
  });
  clearLiveCache(kb);
  return out;
}

/** Serve an older published version, or the newest again with null. */
export async function holdDb(kb: string, version: string | null) {
  if (version !== null && !DB_VERSION.test(version)) throw new Error('Not a published version.');
  const r = await db()`update chat_kbs set hold = ${version} where id = ${kb}
    and (${version}::text is null or exists (select 1 from chat_kb_versions where kb = ${kb} and version = ${version} and published_at is not null))`;
  if (!r.count) throw new Error('No such published version.');
  clearLiveCache(kb);
}

// ---------- Answers ----------

const synCache = new Map<string, { at: number; index: Synonyms }>();

async function dbSynonyms(kb: string, version: string): Promise<Synonyms> {
  const id = `${kb}:${version}`;
  const hit = synCache.get(id);
  if (hit && Date.now() - hit.at < 60_000) return hit.index;
  const [r] = await db()<{ synonyms: { term: string; synonyms: string[] }[] }[]>`select synonyms from chat_kb_versions where kb = ${kb} and version = ${version}`;
  const index = synonymIndex(r?.synonyms ?? []);
  synCache.set(id, { at: Date.now(), index });
  return index;
}

interface Hit {
  key: string;
  question: string;
  also?: string[];
  answer: string;
  source_path: string | null;
  hits: number;
  exact: number;
  matched: number[];
  exactMatched: number[];
  rank: number;
}

const entryAnswer = (f: Pick<Hit, 'key' | 'question' | 'answer' | 'source_path'>, confidence: number): ChatReply['answer'] => ({
  kind: 'faq',
  key: f.key,
  question: f.question,
  html: renderMarkdown(f.answer),
  href: f.source_path,
  actions: [],
  confidence,
});

/** Answer from one customer knowledge base version: words, checked and widened by meaning (#104). */
export async function askDb(q: string, kb: string, version: string | null, mode?: MatchMode): Promise<ChatReply> {
  const words = await askDbWords(q, kb, version);
  if (!version || matchMode(mode) === 'words') return words;
  return withMeaning(q, words, { table: 'db', kb, version }, () => true, (k) => dbEntryByKey(k, kb, version));
}

/** Word matching alone in one customer knowledge base version. */
export async function askDbWords(q: string, kb: string, version: string | null): Promise<ChatReply> {
  if (!version) return { answer: { kind: 'none', confidence: 0 }, related: [] };
  const groups = queryGroups(q, await dbSynonyms(kb, version));
  if (!groups.length) return { answer: { kind: 'none', confidence: 0 }, related: [] };
  const plain = queryWords(q);
  const sql = db();
  const [{ words }] = await sql<{ words: number }[]>`
    select count(*)::int as words from unnest(${groups}::text[]) g where numnode(to_tsquery('english', g)) > 0`;
  if (!words) return { answer: { kind: 'none', confidence: 0 }, related: [] };
  // How common each word is in this knowledge base version (#100)
  const [stats] = await sql<{ df: number[]; live: boolean[]; total: number }[]>`
    select
      array(select (select count(*)::int from chat_kb_entries f where f.kb = ${kb} and f.version = ${version} and f.search @@ to_tsquery('english', t.g)) from unnest(${groups}::text[]) with ordinality t(g, i) order by t.i) as df,
      array(select numnode(to_tsquery('english', t.g)) > 0 from unnest(${groups}::text[]) with ordinality t(g, i) order by t.i) as live,
      (select count(*)::int from chat_kb_entries f where f.kb = ${kb} and f.version = ${version}) as total`;
  const weights = groupWeights(stats.df, stats.total, stats.live);
  const hits = (
    await sql<Hit[]>`
      select f.key, f.question, f.also, f.answer, f.source_path, f.sort, ts_rank_cd(f.search, q)::float8 as rank,
        (select count(*)::int from unnest(${groups}::text[]) g where f.search @@ to_tsquery('english', g)) as hits,
        (select count(*)::int from unnest(${plain}::text[]) w where f.search @@ to_tsquery('english', w)) as exact,
        array(select (t.i - 1)::int from unnest(${groups}::text[]) with ordinality t(g, i) where f.search @@ to_tsquery('english', t.g)) as matched,
        array(select (t.i - 1)::int from unnest(${plain}::text[]) with ordinality t(w, i) where f.search @@ to_tsquery('english', t.w)) as "exactMatched"
      from chat_kb_entries f, to_tsquery('english', ${anyOf(groups)}) q
      where f.kb = ${kb} and f.version = ${version} and f.search @@ q
      order by hits desc, rank desc, sort, key
      limit 15`
  )
    .map((h) => ({ ...h, similar: bestSimilarity(q, h.question, h.also) }))
    .sort(byWeightedMatch(weights))
    .slice(0, 5);
  const choice = chooseAnswer(hits, [], words, { faqs: weights });
  const shown = choice.kind === 'faq' ? choice.faq.key : null;
  const related = hits.filter((h) => h.key !== shown).slice(0, 3).map((h) => ({ key: h.key, question: h.question }));
  if (choice.kind === 'faq') return { answer: entryAnswer(choice.faq, choice.confidence), related };
  return { answer: { kind: 'none', confidence: choice.confidence }, related };
}

export async function dbEntryByKey(key: string, kb: string, version: string | null): Promise<ChatReply | null> {
  if (!version) return null;
  const [f] = await db()<Hit[]>`select key, question, answer, source_path from chat_kb_entries where kb = ${kb} and version = ${version} and key = ${key}`;
  return f ? { answer: entryAnswer(f, 1), related: [] } : null;
}

export async function dbFeatured(kb: string, version: string | null, limit = 4): Promise<RelatedQuestion[]> {
  if (!version) return [];
  return db()<RelatedQuestion[]>`
    select key, question from chat_kb_entries where kb = ${kb} and version = ${version} and featured order by sort, key limit ${limit}`;
}
