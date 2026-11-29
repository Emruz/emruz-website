import 'server-only';
import { db } from './host';
import { embed, meaningAvailable } from './meaning';
import { closeness, decide, entryTexts, flatten, unflatten, type SemHit } from './meaning-core';
import type { ChatReply } from './answers';

/**
 * Meaning matching against stored fingerprints (#104). An entry's fingerprints are computed the
 * first time its version is searched (or after it changes) and stored with it; published versions
 * never change, so they are cached for good, drafts for 30 seconds.
 */

export type MatchMode = 'meaning' | 'words';

/** Matching words only: no model, CHAT_MATCHING=words, or asked for (evaluation, outside production). */
export function matchMode(asked?: MatchMode | null): MatchMode {
  if (asked === 'words' || process.env.CHAT_MATCHING === 'words' || !meaningAvailable()) return 'words';
  return 'meaning';
}

interface EntryMeaning {
  question: string;
  vecs: number[][];
}

type Source = { table: 'kb'; kb: null; version: string } | { table: 'db'; kb: string; version: string };

const cache = new Map<string, { at: number; entries: Map<string, EntryMeaning> }>();
const DRAFT_TTL_MS = 30_000;
const isDraft = (v: string) => v === 'draft';

async function load(src: Source): Promise<Map<string, EntryMeaning>> {
  const id = `${src.table}:${src.kb ?? ''}:${src.version}`;
  const hit = cache.get(id);
  if (hit && (!isDraft(src.version) || Date.now() - hit.at < DRAFT_TTL_MS)) return hit.entries;
  const sql = db();
  type Row = { key: string; question: string; also: string[] | null; answer: string; vecs: number[] | null };
  const rows =
    src.table === 'kb'
      ? await sql<Row[]>`select key, question, also, answer, vecs from kb_entries where version = ${src.version}`
      : await sql<Row[]>`select key, question, also, answer, vecs from chat_kb_entries where kb = ${src.kb} and version = ${src.version}`;
  const missing = rows.filter((r) => !unflatten(r.vecs).length);
  if (missing.length) {
    const texts = missing.map((r) => entryTexts(r));
    const vecs = await embed(texts.flat());
    if (vecs) {
      let i = 0;
      for (const [n, r] of missing.entries()) {
        const mine = vecs.slice(i, i + texts[n].length);
        i += texts[n].length;
        r.vecs = flatten(mine);
        if (src.table === 'kb') await sql`update kb_entries set vecs = ${r.vecs} where version = ${src.version} and key = ${r.key}`;
        else await sql`update chat_kb_entries set vecs = ${r.vecs} where kb = ${src.kb} and version = ${src.version} and key = ${r.key}`;
      }
    }
  }
  const entries = new Map(rows.map((r) => [r.key, { question: r.question, vecs: unflatten(r.vecs) }]));
  cache.set(id, { at: Date.now(), entries });
  return entries;
}

const qCache = new Map<string, number[]>();
async function questionVector(q: string): Promise<number[] | null> {
  const k = q.trim().toLowerCase();
  const hit = qCache.get(k);
  if (hit) return hit;
  const v = (await embed([q]))?.[0] ?? null;
  if (v) {
    if (qCache.size > 500) qCache.clear();
    qCache.set(k, v);
  }
  return v;
}

/**
 * Word matching's reply, checked and widened by meaning. `allowed` limits the entries to the ones
 * this visitor may see; `byKey` reads one entry as a reply.
 */
export async function withMeaning(
  q: string,
  words: ChatReply,
  src: Source,
  allowed: (key: string) => boolean,
  byKey: (key: string) => Promise<ChatReply | null>,
): Promise<ChatReply> {
  const qv = await questionVector(q);
  if (!qv) return words;
  const entries = await load(src);
  const sem: SemHit[] = [...entries.entries()]
    .filter(([key, e]) => allowed(key) && e.vecs.length)
    .map(([key, e]) => ({ key, sim: closeness(qv, e.vecs) }))
    .sort((a, b) => b.sim - a.sim);
  if (!sem.length) return words;
  const wordsKey = words.answer.kind === 'faq' ? words.answer.key : null;
  const d = decide(sem, wordsKey);
  const question = (key: string) => entries.get(key)?.question ?? key;
  if (d.kind === 'answer') {
    const related = sem
      .filter((s) => s.key !== d.key && s.sim >= 0.3)
      .slice(0, 3)
      .map((s) => ({ key: s.key, question: question(s.key) }));
    if (words.answer.kind === 'faq' && words.answer.key === d.key) return { answer: { ...words.answer, confidence: d.confidence }, related };
    const r = await byKey(d.key);
    if (r && r.answer.kind === 'faq') return { answer: { ...r.answer, confidence: d.confidence }, related };
    return words;
  }
  // A page the words found still answers, unless meaning saw a close call between entries
  if (words.answer.kind === 'page' && !d.ambiguous) return words;
  const related = d.related.length ? d.related.map((key) => ({ key, question: question(key) })) : words.related;
  return { answer: { kind: 'none', confidence: Math.round((sem[0]?.sim ?? 0) * 100) / 100 }, related };
}
