import 'server-only';
import { normSql } from '@/lib/chat-digest';
import { db, logEvent } from '../db';
import {
  LOW_CONFIDENCE, REMOVED, REVIEW_DAYS, checkFaq, faqHash, planImport,
  type Audience, type Faq, type ImportPlan,
} from './core';
import { clearSynonymCache } from './faq';

/**
 * Admin side of the chat bot (#97): edit FAQs and synonyms, resolve conflicts between code and
 * admin versions, review what people asked, and import FAQs. Every admin change marks the FAQ
 * admin-edited, so a later code sync never overwrites it.
 */

export interface FaqRow {
  id: string;
  key: string;
  question: string;
  answer: string;
  audience: Audience[];
  source_path: string | null;
  tags: string[];
  actions: string[];
  featured: boolean;
  sort: number;
  origin: 'code' | 'admin';
  code_hash: string | null;
  pending_code: Faq | null;
  pending_hash: string | null;
  admin_edited_at: Date | null;
  admin_edited_by: string | null;
  retired_at: Date | null;
  updated_at: Date;
}

export const rowToFaq = (r: Pick<FaqRow, 'key' | 'question' | 'answer' | 'audience' | 'source_path' | 'tags' | 'actions' | 'featured' | 'sort'>): Faq => ({
  key: r.key,
  question: r.question,
  answer: r.answer,
  audience: r.audience,
  source: r.source_path,
  tags: r.tags,
  actions: r.actions,
  featured: r.featured,
  sort: r.sort,
});

export async function listFaqs(): Promise<FaqRow[]> {
  return db()<FaqRow[]>`select id, key, question, answer, audience, source_path, tags, actions, featured, sort, origin, code_hash,
      pending_code, pending_hash, admin_edited_at, admin_edited_by, retired_at, updated_at
    from faqs order by retired_at is not null, pending_hash is null, key`;
}

export async function getFaq(key: string): Promise<FaqRow | null> {
  const [r] = await db()<FaqRow[]>`select id, key, question, answer, audience, source_path, tags, actions, featured, sort, origin, code_hash,
      pending_code, pending_hash, admin_edited_at, admin_edited_by, retired_at, updated_at
    from faqs where key = ${key}`;
  return r ?? null;
}

export type SaveResult = { ok: true; key: string } | { ok: false; error: string };

/** Add or change an FAQ from the admin form. `originalKey` is null for a new one. */
export async function saveFaq(input: Parameters<typeof checkFaq>[0], originalKey: string | null, actor: string): Promise<SaveResult> {
  const c = checkFaq(input);
  if (!c.ok) return { ok: false, error: c.problem };
  const f = c.faq;
  const sql = db();
  if (originalKey && originalKey !== f.key) return { ok: false, error: 'The key of an existing FAQ can’t change; code sync matches by key.' };
  if (!originalKey) {
    const [taken] = await sql`select 1 from faqs where key = ${f.key}`;
    if (taken) return { ok: false, error: `An FAQ with the key ${f.key} already exists.` };
    await sql`insert into faqs (key, question, answer, audience, source_path, tags, actions, featured, sort, origin, admin_edited_at, admin_edited_by)
      values (${f.key}, ${f.question}, ${f.answer}, ${f.audience}, ${f.source}, ${f.tags}, ${f.actions}, ${f.featured}, ${f.sort},
        'admin', now(), ${actor})`;
    await logEvent('faq_created', { key: f.key }, { actor });
    return { ok: true, key: f.key };
  }
  const r = await sql`update faqs set question = ${f.question}, answer = ${f.answer}, audience = ${f.audience}, source_path = ${f.source},
      tags = ${f.tags}, actions = ${f.actions}, featured = ${f.featured}, sort = ${f.sort},
      admin_edited_at = now(), admin_edited_by = ${actor}, updated_at = now()
    where key = ${f.key}`;
  if (!r.count) return { ok: false, error: 'That FAQ no longer exists.' };
  await logEvent('faq_edited', { key: f.key }, { actor });
  return { ok: true, key: f.key };
}

/** Retire or restore. Counts as an admin edit, so code sync leaves it as the admin set it. */
export async function setFaqRetired(key: string, retired: boolean, actor: string) {
  if (retired) {
    await db()`update faqs set retired_at = now(), admin_edited_at = now(), admin_edited_by = ${actor}, updated_at = now() where key = ${key}`;
  } else {
    await db()`update faqs set retired_at = null, admin_edited_at = now(), admin_edited_by = ${actor}, updated_at = now() where key = ${key}`;
  }
  await logEvent(retired ? 'faq_retired' : 'faq_restored', { key }, { actor });
}

/**
 * Settle a conflict. "admin" keeps the live admin version and stops flagging this code change;
 * "code" takes the code version (or retires the FAQ when its file was removed) and hands the FAQ
 * back to code sync.
 */
export async function resolveConflict(key: string, keep: 'admin' | 'code', actor: string): Promise<boolean> {
  const sql = db();
  return sql.begin(async (tx) => {
    const [r] = await tx<FaqRow[]>`select key, pending_code, pending_hash from faqs where key = ${key} and pending_hash is not null for update`;
    if (!r) return false;
    if (keep === 'admin') {
      if (r.pending_hash === REMOVED) {
        // The code file is gone: the FAQ is the admin's from now on
        await tx`update faqs set origin = 'admin', code_hash = null, pending_code = null, pending_hash = null, updated_at = now() where key = ${key}`;
      } else {
        await tx`update faqs set code_hash = pending_hash, pending_code = null, pending_hash = null, updated_at = now() where key = ${key}`;
      }
    } else if (r.pending_hash === REMOVED) {
      await tx`update faqs set retired_at = now(), admin_edited_at = null, admin_edited_by = null, pending_code = null, pending_hash = null,
          updated_at = now() where key = ${key}`;
    } else {
      const c = checkFaq({ ...r.pending_code!, key });
      if (!c.ok) return false;
      const f = c.faq;
      await tx`update faqs set question = ${f.question}, answer = ${f.answer}, audience = ${f.audience}, source_path = ${f.source},
          tags = ${f.tags}, actions = ${f.actions}, featured = ${f.featured}, sort = ${f.sort}, origin = 'code', code_hash = ${faqHash(f)},
          pending_code = null, pending_hash = null, admin_edited_at = null, admin_edited_by = null, retired_at = null, updated_at = now()
        where key = ${key}`;
    }
    await tx`insert into events (kind, actor, detail) values ('faq_conflict_resolved', ${actor}, ${tx.json({ key, keep })})`;
    return true;
  });
}

// ---------- Synonyms ----------

export async function listSynonyms() {
  return db()<{ term: string; synonyms: string[]; updated_by: string | null; updated_at: Date }[]>`
    select term, synonyms, updated_by, updated_at from chat_synonyms order by term`;
}

/** Replace the whole list. */
export async function saveSynonyms(rows: { term: string; synonyms: string[] }[], actor: string) {
  await db().begin(async (tx) => {
    await tx`delete from chat_synonyms where term <> all(${rows.map((r) => r.term)}::text[])`;
    for (const r of rows) {
      await tx`insert into chat_synonyms (term, synonyms, updated_by, updated_at) values (${r.term}, ${r.synonyms}, ${actor}, now())
        on conflict (term) do update set synonyms = excluded.synonyms,
          updated_by = case when chat_synonyms.synonyms = excluded.synonyms then chat_synonyms.updated_by else excluded.updated_by end,
          updated_at = case when chat_synonyms.synonyms = excluded.synonyms then chat_synonyms.updated_at else now() end`;
    }
  });
  clearSynonymCache();
  await logEvent('chat_synonyms_saved', { terms: rows.length }, { actor });
}

// ---------- Import ----------

export async function importPlan(faqs: Faq[]): Promise<ImportPlan> {
  const rows = await listFaqs();
  return planImport(faqs, new Map(rows.map((r) => [r.key, rowToFaq(r)])));
}

/** Apply an import as admin edits. Returns the counts applied. */
export async function applyImport(faqs: Faq[], actor: string): Promise<{ added: number; changed: number }> {
  const plan = await importPlan(faqs);
  await db().begin(async (tx) => {
    for (const f of plan.add) {
      await tx`insert into faqs (key, question, answer, audience, source_path, tags, actions, featured, sort, origin, admin_edited_at, admin_edited_by)
        values (${f.key}, ${f.question}, ${f.answer}, ${f.audience}, ${f.source}, ${f.tags}, ${f.actions}, ${f.featured}, ${f.sort},
          'admin', now(), ${actor})
        on conflict (key) do nothing`;
    }
    for (const f of plan.change) {
      await tx`update faqs set question = ${f.question}, answer = ${f.answer}, audience = ${f.audience}, source_path = ${f.source},
          tags = ${f.tags}, actions = ${f.actions}, featured = ${f.featured}, sort = ${f.sort},
          admin_edited_at = now(), admin_edited_by = ${actor}, updated_at = now()
        where key = ${f.key}`;
    }
  });
  await logEvent('faq_imported', { added: plan.add.length, changed: plan.change.length }, { actor });
  return { added: plan.add.length, changed: plan.change.length };
}

// ---------- Review ----------

export interface ReviewQuestion {
  norm: string;
  question: string;
  count: number;
  last: Date;
  faq_key: string | null;
  confidence: number | null;
}

export interface LowRated {
  faq_key: string;
  question: string | null;
  down: number;
  up: number;
  last: Date;
  examples: string[];
}

export interface Review {
  unanswered: ReviewQuestion[];
  lowConfidence: ReviewQuestion[];
  lowRated: LowRated[];
  conflicts: { key: string; question: string; removed: boolean }[];
  totals: { questions: number; answered: number; unanswered: number; rated_up: number; rated_down: number; leads: number };
}


/**
 * Questions from the last REVIEW_DAYS days that need attention. Questions marked done are
 * hidden, and admin edits count as authoritative: a low-confidence or low-rated answer drops
 * off once an admin has edited that FAQ after it was asked or rated.
 */
export async function reviewData(): Promise<Review> {
  const sql = db();
  const norm = sql.unsafe(normSql('l.question'));
  const unanswered = await sql<ReviewQuestion[]>`
    select ${norm} as norm, min(l.question) as question, count(*)::int as count, max(l.at) as last, null as faq_key, null as confidence
    from chat_logs l
    where l.answer_kind = 'none' and l.at > now() - make_interval(days => ${REVIEW_DAYS})
      and not exists (select 1 from chat_review_done d where d.question_norm = ${norm})
    group by 1 having ${norm} <> '' order by count desc, last desc limit 50`;
  const lowConfidence = await sql<ReviewQuestion[]>`
    select ${norm} as norm, min(l.question) as question, count(*)::int as count, max(l.at) as last,
      coalesce(l.faq_key, l.page_path) as faq_key, round(avg(l.confidence)::numeric, 2)::float8 as confidence
    from chat_logs l left join faqs f on f.key = l.faq_key
    where l.answer_kind <> 'none' and l.confidence < ${LOW_CONFIDENCE} and l.at > now() - make_interval(days => ${REVIEW_DAYS})
      and not exists (select 1 from chat_review_done d where d.question_norm = ${norm})
      and (f.admin_edited_at is null or f.admin_edited_at < l.at)
    group by 1, 5 order by count desc, last desc limit 50`;
  const lowRated = await sql<LowRated[]>`
    select l.faq_key, f.question,
      count(*) filter (where l.rating = -1)::int as down, count(*) filter (where l.rating = 1)::int as up,
      max(l.rated_at) as last,
      (array_agg(l.question order by l.rated_at desc) filter (where l.rating = -1))[1:3] as examples
    from chat_logs l join faqs f on f.key = l.faq_key
    where l.rating is not null and l.rated_at > now() - make_interval(days => ${REVIEW_DAYS})
      and (f.admin_edited_at is null or f.admin_edited_at < l.rated_at)
    group by l.faq_key, f.question
    having count(*) filter (where l.rating = -1) > 0
      and count(*) filter (where l.rating = -1) >= count(*) filter (where l.rating = 1)
    order by down desc limit 50`;
  const conflicts = await sql<{ key: string; question: string; removed: boolean }[]>`
    select key, question, pending_hash = ${REMOVED} as removed from faqs where pending_hash is not null order by key`;
  const [totals] = await sql<Review['totals'][]>`
    select count(*)::int as questions,
      count(*) filter (where answer_kind <> 'none')::int as answered,
      count(*) filter (where answer_kind = 'none')::int as unanswered,
      count(*) filter (where rating = 1)::int as rated_up,
      count(*) filter (where rating = -1)::int as rated_down,
      (select count(*)::int from chat_leads where status = 'confirmed' and created_at > now() - make_interval(days => ${REVIEW_DAYS})) as leads
    from chat_logs where at > now() - make_interval(days => ${REVIEW_DAYS})`;
  return { unanswered, lowConfidence, lowRated, conflicts, totals };
}

export async function markReviewed(norm: string, actor: string, faqKey: string | null = null) {
  const n = norm.trim().slice(0, 300);
  if (!n) return;
  await db()`insert into chat_review_done (question_norm, faq_key, done_by) values (${n}, ${faqKey}, ${actor})
    on conflict (question_norm) do update set faq_key = coalesce(excluded.faq_key, chat_review_done.faq_key), done_by = excluded.done_by, done_at = now()`;
}

export async function syncStatus() {
  const [r] = await db()<{ synced_at: Date | null; detail: { inserted?: number; updated?: number; conflicts?: number; retired?: number; problems?: string[] } }[]>`
    select synced_at, detail from chat_sync where id = 1`;
  const [p] = await db()<{ pages: number; last: Date | null }[]>`select count(*)::int as pages, max(fetched_at) as last from chat_pages where body <> ''`;
  return { syncedAt: r?.synced_at ?? null, detail: r?.detail ?? {}, pages: p.pages, pagesAt: p.last };
}
