import 'server-only';
import { renderMarkdown } from '@/lib/markdown';
import { signInHref } from '@/lib/signin-next';
import { currentAccount, isAdmin } from '../session';
import { db } from '../db';
import { staffRole } from '../workbench';
import { partnerRole } from '../partners';
import {
  REMOVED, anyOf, audiencesFor, offerActions, chooseAnswer, contentHash, faqHash, loadFaqDir, planIsEmpty, planSync, queryGroups, synonymIndex,
  type Audience, type Faq, type FaqRowState, type OfferedAction, type Synonyms,
} from './core';

/**
 * Chat bot FAQs (#93). Code FAQs in content/faq/ are synced to the database by key on the
 * first chat request after a deploy changes them; see planSync for the rules.
 */

let syncedHash: string | null = null;
let syncing: Promise<void> | null = null;

/** Sync the code FAQs if this deploy changed them. Safe to call on every request. */
export async function ensureFaqsSynced(): Promise<void> {
  if (syncedHash) return;
  if (!syncing) {
    syncing = syncFaqs()
      .then((h) => {
        syncedHash = h ?? 'none';
      })
      .catch((e) => console.error('chat: FAQ sync failed', e instanceof Error ? e.message : e))
      .finally(() => {
        syncing = null;
      });
  }
  return syncing;
}

const faqParams = (f: Faq) => ({
  question: f.question,
  answer: f.answer,
  audience: f.audience,
  source_path: f.source,
  tags: f.tags,
  actions: f.actions,
  featured: f.featured,
  sort: f.sort,
});

/** Returns the content hash now in the database, or null when there was nothing to sync from. */
export async function syncFaqs(): Promise<string | null> {
  const { faqs, problems } = loadFaqDir();
  if (problems.length) console.error(`chat: ${problems.length} FAQ file problem(s):\n${problems.join('\n')}`);
  // Never retire everything because the folder is missing from a build
  if (!faqs.length) return null;
  const hash = contentHash(faqs);
  const sql = db();
  const [state] = await sql<{ content_hash: string | null }[]>`select content_hash from chat_sync where id = 1`;
  if (state?.content_hash === hash) return hash;
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('chat_faq_sync'))`;
    const [again] = await tx<{ content_hash: string | null }[]>`select content_hash from chat_sync where id = 1`;
    if (again?.content_hash === hash) return;
    const rows = await tx<FaqRowState[]>`
      select key, origin, code_hash, pending_hash, admin_edited_at is not null as admin_edited, retired_at is not null as retired
      from faqs`;
    const plan = planSync(faqs, rows);
    for (const f of plan.insert) {
      const p = faqParams(f);
      await tx`insert into faqs (key, question, answer, audience, source_path, tags, actions, featured, sort, origin, code_hash)
        values (${f.key}, ${p.question}, ${p.answer}, ${p.audience}, ${p.source_path}, ${p.tags}, ${p.actions}, ${p.featured}, ${p.sort},
          'code', ${faqHash(f)})`;
    }
    for (const f of plan.update) {
      const p = faqParams(f);
      await tx`update faqs set question = ${p.question}, answer = ${p.answer}, audience = ${p.audience}, source_path = ${p.source_path},
          tags = ${p.tags}, actions = ${p.actions}, featured = ${p.featured}, sort = ${p.sort}, code_hash = ${faqHash(f)},
          pending_code = null, pending_hash = null, retired_at = null, updated_at = now()
        where key = ${f.key} and admin_edited_at is null`;
    }
    for (const f of plan.conflict) {
      await tx`update faqs set pending_code = ${tx.json(f as never)}, pending_hash = ${faqHash(f)}, updated_at = now()
        where key = ${f.key} and admin_edited_at is not null`;
    }
    if (plan.retire.length) {
      await tx`update faqs set retired_at = now(), updated_at = now()
        where key in ${tx(plan.retire)} and admin_edited_at is null and origin = 'code' and retired_at is null`;
    }
    if (plan.removed.length) {
      await tx`update faqs set pending_code = null, pending_hash = ${REMOVED}, updated_at = now()
        where key in ${tx(plan.removed)} and admin_edited_at is not null`;
    }
    const detail = {
      inserted: plan.insert.length,
      updated: plan.update.length,
      conflicts: plan.conflict.length + plan.removed.length,
      retired: plan.retire.length,
      problems: problems.slice(0, 20),
    };
    await tx`update chat_sync set content_hash = ${hash}, synced_at = now(), detail = ${tx.json(detail)} where id = 1`;
    if (!planIsEmpty(plan)) console.log('chat: FAQs synced', JSON.stringify(detail));
  });
  return hash;
}

// ---------- Audience ----------

/** The current visitor: their account, if signed in, and the FAQ audiences they may see. */
export async function chatVisitor(): Promise<{ accountId: string | null; audiences: Audience[] }> {
  const a = await currentAccount();
  if (!a) return { accountId: null, audiences: audiencesFor({ signedIn: false }) };
  const [staff, partner] = await Promise.all([staffRole(a), partnerRole(a)]);
  // An admin viewing the site as someone is not that person: their questions stay unlinked
  return { accountId: a.impersonatedBy ? null : a.id, audiences: audiencesFor({ signedIn: true, staff: !!staff, partner: !!partner, admin: isAdmin(a) }) };
}

export const chatAudiences = async () => (await chatVisitor()).audiences;

// ---------- Synonyms ----------

const SYN_TTL_MS = 60_000;
let synCache: { at: number; index: Synonyms } | null = null;

export async function synonyms(): Promise<Synonyms> {
  if (synCache && Date.now() - synCache.at < SYN_TTL_MS) return synCache.index;
  const rows = await db()<{ term: string; synonyms: string[] }[]>`select term, synonyms from chat_synonyms`;
  synCache = { at: Date.now(), index: synonymIndex(rows) };
  return synCache.index;
}

/** Drop the cached synonyms on this instance, after an admin edit. */
export const clearSynonymCache = () => {
  synCache = null;
};

// ---------- Search and answers ----------

export interface FaqHit {
  key: string;
  question: string;
  answer: string;
  source_path: string | null;
  actions: string[];
  hits: number;
  rank: number;
}

export interface PageHit {
  path: string;
  title: string;
  snippet: string;
  hits: number;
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

/** Answer a visitor's question from the FAQs and pages they may see. */
export async function ask(q: string, who: Asker): Promise<ChatReply> {
  const { audiences } = who;
  const groups = queryGroups(q, await synonyms());
  if (!groups.length) return { answer: { kind: 'none', confidence: 0 }, related: [] };
  const sql = db();
  const orQuery = anyOf(groups);
  const [{ words }] = await sql<{ words: number }[]>`
    select count(*)::int as words from unnest(${groups}::text[]) g where numnode(to_tsquery('english', g)) > 0`;
  if (!words) return { answer: { kind: 'none', confidence: 0 }, related: [] };
  const faqs = await sql<FaqHit[]>`
    select f.key, f.question, f.answer, f.source_path, f.actions, ts_rank_cd(f.search, q)::float8 as rank,
      (select count(*)::int from unnest(${groups}::text[]) g where f.search @@ to_tsquery('english', g)) as hits
    from faqs f, to_tsquery('english', ${orQuery}) q
    where f.retired_at is null and f.audience && ${audiences}::text[] and f.search @@ q
    order by hits desc, rank desc, f.sort, f.key
    limit 5`;
  const pages = await sql<PageHit[]>`
    select p.path, p.title, ts_rank_cd(p.search, q)::float8 as rank,
      (select count(*)::int from unnest(${groups}::text[]) g where p.search @@ to_tsquery('english', g)) as hits,
      ts_headline('english', p.body, q, 'MaxWords=35, MinWords=15, MaxFragments=1, StartSel="", StopSel=""') as snippet
    from chat_pages p, to_tsquery('english', ${orQuery}) q
    where p.search @@ q
    order by hits desc, rank desc, p.path
    limit 3`;
  const choice = chooseAnswer(faqs, pages, words);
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
  const { audiences } = who;
  const [f] = await db()<FaqHit[]>`
    select key, question, answer, source_path, actions from faqs
    where key = ${key} and retired_at is null and audience && ${audiences}::text[]`;
  return f ? { answer: faqAnswer(f, 1, who), related: [] } : null;
}

/** Starting questions for the visitor's audiences. */
export async function featuredQuestions(audiences: Audience[], limit = 4): Promise<RelatedQuestion[]> {
  // Questions for a narrower audience first, so signed-in people see what's specific to them
  return db()<RelatedQuestion[]>`
    select key, question from faqs
    where featured and retired_at is null and audience && ${audiences}::text[]
    order by 'public' = any(audience), sort, key
    limit ${limit}`;
}
