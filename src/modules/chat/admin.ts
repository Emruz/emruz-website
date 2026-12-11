import 'server-only';
import { normSql } from './digest';
import { chatHost, db, logEvent } from './host';
import { DRAFT, ENTRIES_DIR, SYNONYMS_FILE, draftDiff, type KbEntry } from './kb-core';
import { DRAFTS, MAIN, branchSha, compare, deleteFile, ensureDrafts, kbConfigured, putFile } from './kb-github';
import { currentVersion, draftRow, entriesOf, listVersions, refreshDraft, type VersionRow } from './kb-store';
import { LOW_CONFIDENCE, REVIEW_DAYS, checkFaq, faqToMarkdown, synonymsToText, type Faq } from './core';

/**
 * Admin side of the chat bot (#97), editing the knowledge base in Emruz/emruz-kb (#98). Saving
 * commits to the drafts branch; nothing reaches the chat or the apps until an admin publishes a
 * version. The review page shows what people asked, which version answered, and what the live
 * version and the draft would answer now.
 */

export interface Author {
  name: string;
  email: string;
}

export const entryPath = (key: string) => `${ENTRIES_DIR}/${key}.md`;

export interface KbStatus {
  configured: boolean;
  current: string | null;
  versions: VersionRow[];
  draft: VersionRow | null;
  /** What the draft changes against the live version, by entry key. */
  pending: { added: string[]; changed: string[]; removed: string[]; synonyms: boolean };
  /** Commits on drafts not yet on main (null when GitHub could not be asked). */
  aheadBy: number | null;
  /** Commits on main not yet on drafts (null when GitHub could not be asked). */
  behindBy: number | null;
  error: string | null;
}

export async function kbStatus(): Promise<KbStatus> {
  const configured = kbConfigured();
  const [current, versions] = await Promise.all([currentVersion(), listVersions()]);
  let draft = await draftRow();
  let aheadBy: number | null = null;
  let behindBy: number | null = null;
  let error: string | null = null;
  if (configured) {
    try {
      draft = (await refreshDraft()) ?? draft;
      // No drafts branch yet: nothing waiting (it is made on the first save)
      const c = (await branchSha(DRAFTS)) ? await compare(MAIN, DRAFTS) : { ahead_by: 0, behind_by: 0 };
      aheadBy = c.ahead_by;
      behindBy = c.behind_by;
    } catch (e) {
      error = e instanceof Error ? e.message : 'GitHub could not be reached.';
    }
  }
  const [live, drafted] = await Promise.all([current ? entriesOf(current) : [], draft ? entriesOf(DRAFT) : []]);
  const diff = draft ? draftDiff(live, drafted) : { added: [], changed: [], removed: [] };
  const synonymsChanged = draft && current ? await synonymsDiffer(current, DRAFT) : false;
  return { configured, current, versions, draft, pending: { ...diff, synonyms: synonymsChanged }, aheadBy, behindBy, error };
}

async function synonymsDiffer(a: string, b: string): Promise<boolean> {
  const rows = await db()<{ version: string; synonyms: { term: string; synonyms: string[] }[] }[]>`
    select version, synonyms from kb_versions where version in (${a}, ${b})`;
  const text = (v: string) => synonymsToText(rows.find((r) => r.version === v)?.synonyms ?? []);
  return text(a) !== text(b);
}

/** An entry in the live version and in the draft, for the edit page. */
export async function entryVersions(key: string): Promise<{ live: KbEntry | null; draft: KbEntry | null; current: string | null }> {
  const current = await currentVersion();
  const [live, draft] = await Promise.all([current ? entriesOf(current) : [], entriesOf(DRAFT)]);
  return { live: live.find((e) => e.key === key) ?? null, draft: draft.find((e) => e.key === key) ?? null, current };
}

export type SaveResult = { ok: true; key: string; changed: boolean } | { ok: false; error: string };

/** Check an entry and commit it to the drafts branch. `originalKey` is null for a new entry. */
export async function saveEntry(input: Parameters<typeof checkFaq>[0], originalKey: string | null, author: Author): Promise<SaveResult> {
  const c = checkFaq(input);
  if (!c.ok) return { ok: false, error: c.problem };
  const f = c.faq;
  if (originalKey && originalKey !== f.key) return { ok: false, error: 'The key of an entry can’t change; the apps match entries by key.' };
  if (!kbConfigured()) return { ok: false, error: 'KB_TOKEN is not set, so the knowledge base can’t be changed from here.' };
  if (!originalKey && (await entriesOf(DRAFT)).some((e) => e.key === f.key)) return { ok: false, error: `An entry with the key ${f.key} already exists.` };
  await ensureDrafts();
  const commit = await putFile(entryPath(f.key), faqToMarkdown(f), `${originalKey ? 'Update' : 'Add'} ${f.key}`, DRAFTS, author);
  // Read the commit just made; with no change, read the branch again so a stale copy repairs itself
  await (commit ? refreshDraft(commit) : refreshDraft(undefined, true));
  await logEvent(originalKey ? 'kb_entry_edited' : 'kb_entry_added', { key: f.key }, { actor: `admin:${author.email}` });
  return { ok: true, key: f.key, changed: !!commit };
}

export async function removeEntry(key: string, author: Author): Promise<boolean> {
  await ensureDrafts();
  const commit = await deleteFile(entryPath(key), `Remove ${key}`, DRAFTS, author);
  const removed = !!commit;
  await (commit ? refreshDraft(commit) : refreshDraft(undefined, true));
  if (removed) await logEvent('kb_entry_removed', { key }, { actor: `admin:${author.email}` });
  return removed;
}

export async function saveSynonymsFile(rows: { term: string; synonyms: string[] }[], author: Author) {
  await ensureDrafts();
  const commit = await putFile(SYNONYMS_FILE, `${synonymsToText(rows)}\n`, 'Update synonyms', DRAFTS, author);
  await (commit ? refreshDraft(commit) : refreshDraft(undefined, true));
  await logEvent('kb_synonyms_saved', { terms: rows.length }, { actor: `admin:${author.email}` });
}

/** Commit imported entries to drafts, one commit each. Returns the keys that changed. */
export async function importEntries(faqs: Faq[], author: Author): Promise<string[]> {
  await ensureDrafts();
  const changed: string[] = [];
  let last: string | false = false;
  for (const f of faqs) {
    const commit = await putFile(entryPath(f.key), faqToMarkdown(f), `Import ${f.key}`, DRAFTS, author);
    if (commit) {
      changed.push(f.key);
      last = commit;
    }
  }
  await (last ? refreshDraft(last) : refreshDraft(undefined, true));
  await logEvent('kb_imported', { changed: changed.length }, { actor: `admin:${author.email}` });
  return changed;
}

// ---------- Review ----------

export interface ReviewQuestion {
  norm: string;
  question: string;
  count: number;
  last: Date;
  faq_key: string | null;
  confidence: number | null;
  versions: string[];
}

export interface LowRated {
  faq_key: string;
  kb_version: string | null;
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
  totals: { questions: number; answered: number; unanswered: number; rated_up: number; rated_down: number; leads: number };
  byVersion: { kb_version: string | null; questions: number; answered: number; rated_up: number; rated_down: number }[];
}

/** Questions from the last REVIEW_DAYS days that need attention. Questions marked done are hidden. */
export async function reviewData(): Promise<Review> {
  const sql = db();
  // emruz.com's own questions only; customers review theirs in the customer admin (#102)
  const org = chatHost().siteKey;
  const norm = sql.unsafe(normSql('l.question'));
  const unanswered = await sql<ReviewQuestion[]>`
    select ${norm} as norm, min(l.question) as question, count(*)::int as count, max(l.at) as last, null as faq_key, null as confidence,
      array_remove(array_agg(distinct l.kb_version), null) as versions
    from chat_logs l
    where l.org = ${org} and l.answer_kind = 'none' and l.at > now() - make_interval(days => ${REVIEW_DAYS})
      and not exists (select 1 from chat_review_done d where d.question_norm = ${norm})
    group by 1 having ${norm} <> '' order by count desc, last desc limit 50`;
  const lowConfidence = await sql<ReviewQuestion[]>`
    select ${norm} as norm, min(l.question) as question, count(*)::int as count, max(l.at) as last,
      coalesce(l.faq_key, l.page_path) as faq_key, round(avg(l.confidence)::numeric, 2)::float8 as confidence,
      array_remove(array_agg(distinct l.kb_version), null) as versions
    from chat_logs l
    where l.org = ${org} and l.answer_kind <> 'none' and l.confidence < ${LOW_CONFIDENCE} and l.at > now() - make_interval(days => ${REVIEW_DAYS})
      and not exists (select 1 from chat_review_done d where d.question_norm = ${norm})
    group by 1, 5 order by count desc, last desc limit 50`;
  const lowRated = await sql<LowRated[]>`
    select l.faq_key, l.kb_version, min(e.question) as question,
      count(*) filter (where l.rating = -1)::int as down, count(*) filter (where l.rating = 1)::int as up,
      max(l.rated_at) as last,
      (array_agg(l.question order by l.rated_at desc) filter (where l.rating = -1))[1:3] as examples
    from chat_logs l left join kb_entries e on e.version = l.kb_version and e.key = l.faq_key
    where l.org = ${org} and l.faq_key is not null and l.rating is not null and l.rated_at > now() - make_interval(days => ${REVIEW_DAYS})
    group by l.faq_key, l.kb_version
    having count(*) filter (where l.rating = -1) > 0
      and count(*) filter (where l.rating = -1) >= count(*) filter (where l.rating = 1)
    order by down desc limit 50`;
  const [totals] = await sql<Review['totals'][]>`
    select count(*)::int as questions,
      count(*) filter (where answer_kind <> 'none')::int as answered,
      count(*) filter (where answer_kind = 'none')::int as unanswered,
      count(*) filter (where rating = 1)::int as rated_up,
      count(*) filter (where rating = -1)::int as rated_down,
      (select count(*)::int from chat_leads where org = ${org} and status = 'confirmed' and created_at > now() - make_interval(days => ${REVIEW_DAYS})) as leads
    from chat_logs where org = ${org} and at > now() - make_interval(days => ${REVIEW_DAYS})`;
  const byVersion = await sql<Review['byVersion']>`
    select kb_version, count(*)::int as questions, count(*) filter (where answer_kind <> 'none')::int as answered,
      count(*) filter (where rating = 1)::int as rated_up, count(*) filter (where rating = -1)::int as rated_down
    from chat_logs where org = ${org} and at > now() - make_interval(days => ${REVIEW_DAYS})
    group by kb_version order by min(at) desc`;
  return { unanswered, lowConfidence, lowRated, totals, byVersion };
}

export async function markReviewed(norm: string, actor: string, faqKey: string | null = null) {
  const n = norm.trim().slice(0, 300);
  if (!n) return;
  await db()`insert into chat_review_done (question_norm, faq_key, done_by) values (${n}, ${faqKey}, ${actor})
    on conflict (question_norm) do update set faq_key = coalesce(excluded.faq_key, chat_review_done.faq_key), done_by = excluded.done_by, done_at = now()`;
}

export async function pagesStatus() {
  const [p] = await db()<{ pages: number; last: Date | null }[]>`select count(*)::int as pages, max(fetched_at) as last from chat_pages where body <> ''`;
  return { pages: p.pages, pagesAt: p.last };
}
