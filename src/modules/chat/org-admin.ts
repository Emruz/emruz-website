import 'server-only';
import { chatHost, db, logEvent, randomToken, sendEmail, sha256, siteUrl } from './host';
import { checkFaq, parseSynonymsText, synonymsToText, MAX_ALSO } from './core';
import { normSql } from './digest';
import { DB_DRAFT, askDb, clearLiveCache, ensureDraft, holdDb, liveDbVersion, publishDb, removeDbEntry, saveDbEntry, saveDbSynonyms, type DbEntry } from './kb-db';
import type { ChatReply } from './answers';
import { leadsCsv } from './leads-csv';
import { SUSPENDED_NOTICE } from './operator-core';
export { leadsCsv };

/**
 * Customer admin (#102): what an organization's owners and editors can see and change. Every
 * function takes an OrgCtx, which only orgContext() makes, after checking the account is a member
 * of that organization; every query is scoped to ctx.org. Customers' organizations only: the
 * host organization (emruz.com) keeps its own admin.
 */

export type OrgRole = 'owner' | 'editor';
export const ORG_ROLES: readonly OrgRole[] = ['owner', 'editor'];
export const INVITE_DAYS = 7;
export const ORG_REVIEW_DAYS = 30;
const LOW_CONFIDENCE = 0.7;

declare const orgCtxBrand: unique symbol;
export interface OrgCtx {
  readonly org: string;
  readonly orgName: string;
  readonly accountId: string;
  readonly email: string;
  readonly role: OrgRole;
  /** Suspended by Emruz (#105): members can read but not change anything. */
  readonly suspended: boolean;
  readonly [orgCtxBrand]: true;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

// ---------- Membership ----------

/** The customer organizations an account belongs to. */
export async function memberOrgs(accountId: string): Promise<{ key: string; name: string; role: OrgRole; suspended: boolean }[]> {
  return db()<{ key: string; name: string; role: OrgRole; suspended: boolean }[]>`
    select o.key, o.name, m.role, not o.active as suspended from chat_members m join chat_orgs o on o.key = m.org
    where m.account_id = ${accountId} and o.kind = 'customer' order by o.name`;
}

/** The context for one organization, or null when the account isn't a member of it. A suspended organization's is read-only. */
export async function orgContext(account: { id: string; email: string }, org: string): Promise<OrgCtx | null> {
  const [m] = await db()<{ name: string; role: OrgRole; active: boolean }[]>`
    select o.name, m.role, o.active from chat_members m join chat_orgs o on o.key = m.org
    where m.org = ${org} and m.account_id = ${account.id} and o.kind = 'customer'`;
  return m ? ({ org, orgName: m.name, accountId: account.id, email: account.email, role: m.role, suspended: !m.active } as OrgCtx) : null;
}

const actor = (ctx: OrgCtx) => `member:${ctx.email}`;
const audit = (ctx: OrgCtx, kind: string, detail: Record<string, unknown> = {}) => logEvent(kind, { org: ctx.org, ...detail }, { accountId: ctx.accountId, actor: actor(ctx) });

function ownerOnly(ctx: OrgCtx) {
  if (ctx.role !== 'owner') throw new Error('Only owners can do that.');
}

/** Nothing changes in a suspended organization (#105). */
export function writable(ctx: OrgCtx) {
  if (ctx.suspended) throw new Error(SUSPENDED_NOTICE);
}

// ---------- Knowledge bases ----------

export interface OrgKb {
  id: string;
  key: string;
  name: string;
  live: string | null;
  hold: string | null;
  entries: number;
  draftChanges: number;
}

/** Entries that differ between the draft and the served version (added, changed or removed). */
async function draftChangeCount(kb: string, live: string | null): Promise<number> {
  const [r] = await db()<{ n: number }[]>`
    select count(*)::int as n from (
      select key, question, also, answer, source_path, tags, featured, sort from chat_kb_entries where kb = ${kb} and version = ${DB_DRAFT}
      except
      select key, question, also, answer, source_path, tags, featured, sort from chat_kb_entries where kb = ${kb} and version = ${live ?? ''}
      union
      select key, null, null, null, null, null, null, null from chat_kb_entries l where l.kb = ${kb} and l.version = ${live ?? ''}
        and exists (select 1 from chat_kb_versions where kb = ${kb} and version = ${DB_DRAFT})
        and not exists (select 1 from chat_kb_entries d where d.kb = ${kb} and d.version = ${DB_DRAFT} and d.key = l.key)
    ) x`;
  return r.n;
}

export async function orgKbs(ctx: OrgCtx): Promise<OrgKb[]> {
  const kbs = await db()<{ id: string; key: string; name: string; hold: string | null }[]>`
    select id, key, name, hold from chat_kbs where org = ${ctx.org} and source = 'db' order by name`;
  return Promise.all(
    kbs.map(async (k) => {
      const live = await liveDbVersion(k.id);
      const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from chat_kb_entries where kb = ${k.id} and version = ${live ?? ''}`;
      return { ...k, live, entries: n, draftChanges: await draftChangeCount(k.id, live) };
    }),
  );
}

/** One of this organization's knowledge bases, by key. */
export async function orgKb(ctx: OrgCtx, kbKey: string): Promise<OrgKb | null> {
  return (await orgKbs(ctx)).find((k) => k.key === kbKey) ?? null;
}

export interface OrgEntry extends DbEntry {
  status: 'live' | 'new' | 'changed';
}

/** The draft's entries (or the served version's when there is no draft yet), each marked new or changed. */
export async function orgEntries(ctx: OrgCtx, kb: OrgKb): Promise<{ entries: OrgEntry[]; removed: string[] }> {
  const sql = db();
  const [d] = await sql<{ n: number }[]>`select count(*)::int as n from chat_kb_versions where kb = ${kb.id} and version = ${DB_DRAFT}`;
  const version = d.n ? DB_DRAFT : (kb.live ?? DB_DRAFT);
  const rows = await sql<(DbEntry & { live_hash: string | null; hash: string })[]>`
    select e.key, e.question, e.also, e.answer, e.source_path, e.tags, e.featured, e.sort,
      md5(row(e.question, e.also, e.answer, e.source_path, e.tags, e.featured, e.sort)::text) as hash,
      (select md5(row(l.question, l.also, l.answer, l.source_path, l.tags, l.featured, l.sort)::text) from chat_kb_entries l
        where l.kb = ${kb.id} and l.version = ${kb.live ?? ''} and l.key = e.key) as live_hash
    from chat_kb_entries e where e.kb = ${kb.id} and e.version = ${version}
    order by e.featured desc, e.sort, e.key`;
  const removed = d.n
    ? (
        await sql<{ key: string }[]>`
          select l.key from chat_kb_entries l where l.kb = ${kb.id} and l.version = ${kb.live ?? ''}
            and not exists (select 1 from chat_kb_entries e where e.kb = ${kb.id} and e.version = ${DB_DRAFT} and e.key = l.key) order by l.key`
      ).map((r) => r.key)
    : [];
  return {
    entries: rows.map(({ live_hash, hash, ...e }) => ({ ...e, status: !live_hash ? 'new' : live_hash === hash ? 'live' : 'changed' })),
    removed,
  };
}

export async function orgEntry(ctx: OrgCtx, kb: OrgKb, key: string): Promise<{ draft: DbEntry | null; live: DbEntry | null }> {
  const sql = db();
  const get = async (version: string) =>
    (await sql<DbEntry[]>`select key, question, also, answer, source_path, tags, featured, sort from chat_kb_entries where kb = ${kb.id} and version = ${version} and key = ${key}`)[0] ?? null;
  const [d] = await sql<{ n: number }[]>`select count(*)::int as n from chat_kb_versions where kb = ${kb.id} and version = ${DB_DRAFT}`;
  const live = kb.live ? await get(kb.live) : null;
  return { draft: d.n ? await get(DB_DRAFT) : live, live };
}

export interface OrgEntryInput {
  key: string;
  question: string;
  also: string[];
  answer: string;
  source: string | null;
  tags: string[];
  featured: boolean;
  sort: number;
}

/** Add or change a draft entry. Customer entries are public, with no actions. */
export async function saveOrgEntry(ctx: OrgCtx, kb: OrgKb, input: OrgEntryInput, isNew: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  writable(ctx);
  const c = checkFaq({ ...input, audience: ['public'], actions: [], products: ['website'] });
  if (!c.ok) return { ok: false, error: c.problem };
  await ensureDraft(kb.id);
  if (isNew) {
    const [dup] = await db()`select 1 from chat_kb_entries where kb = ${kb.id} and version = ${DB_DRAFT} and key = ${c.faq.key}`;
    if (dup) return { ok: false, error: `An entry with the key ${c.faq.key} already exists.` };
  }
  const f = c.faq;
  await saveDbEntry(kb.id, { key: f.key, question: f.question, also: f.also, answer: f.answer, source_path: f.source, tags: f.tags, featured: f.featured, sort: f.sort });
  await audit(ctx, isNew ? 'chat_entry_added' : 'chat_entry_edited', { kb: kb.key, key: f.key });
  return { ok: true };
}

export async function removeOrgEntry(ctx: OrgCtx, kb: OrgKb, key: string): Promise<boolean> {
  writable(ctx);
  await ensureDraft(kb.id);
  const ok = await removeDbEntry(kb.id, key);
  if (ok) await audit(ctx, 'chat_entry_removed', { kb: kb.key, key });
  return ok;
}

export async function orgSynonyms(ctx: OrgCtx, kb: OrgKb): Promise<string> {
  const [d] = await db()<{ synonyms: { term: string; synonyms: string[] }[] }[]>`
    select synonyms from chat_kb_versions where kb = ${kb.id} and version in (${DB_DRAFT}, ${kb.live ?? ''}) order by (version = ${DB_DRAFT}) desc limit 1`;
  return d ? synonymsToText(d.synonyms) : '';
}

export async function saveOrgSynonyms(ctx: OrgCtx, kb: OrgKb, text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  writable(ctx);
  const r = parseSynonymsText(text);
  if (!r.ok) return { ok: false, error: r.error };
  await ensureDraft(kb.id);
  await saveDbSynonyms(kb.id, text);
  await audit(ctx, 'chat_synonyms_saved', { kb: kb.key, terms: r.rows.length });
  return { ok: true };
}

export async function publishOrgKb(ctx: OrgCtx, kb: OrgKb): Promise<{ version: string; entries: number }> {
  writable(ctx);
  if (!kb.draftChanges && kb.live) throw new Error('Nothing to publish: the draft is the same as the live version.');
  const r = await publishDb(kb.id, actor(ctx));
  await audit(ctx, 'chat_kb_published', { kb: kb.key, version: r.version, entries: r.entries });
  return r;
}

export async function orgVersions(ctx: OrgCtx, kb: OrgKb) {
  return db()<{ version: string; published_at: Date; published_by: string | null; entries: number }[]>`
    select version, published_at, published_by, entries from chat_kb_versions
    where kb = ${kb.id} and published_at is not null order by published_at desc limit 50`;
}

/** Serve an older version (roll back), or the newest again with null. */
export async function holdOrgKb(ctx: OrgCtx, kb: OrgKb, version: string | null) {
  writable(ctx);
  await holdDb(kb.id, version);
  clearLiveCache(kb.id);
  await audit(ctx, version ? 'chat_kb_rolled_back' : 'chat_kb_hold_cleared', { kb: kb.key, version });
}

/** The same question against the live version and the draft. */
export async function tryOrgKb(ctx: OrgCtx, kb: OrgKb, q: string): Promise<{ live: ChatReply; draft: ChatReply }> {
  const [d] = await db()<{ n: number }[]>`select count(*)::int as n from chat_kb_versions where kb = ${kb.id} and version = ${DB_DRAFT}`;
  const live = await askDb(q, kb.id, kb.live);
  return { live, draft: d.n ? await askDb(q, kb.id, DB_DRAFT) : live };
}

// ---------- Review ----------

export interface OrgReviewQuestion {
  norm: string;
  question: string;
  count: number;
  last: Date;
  kind: 'none' | 'unsure';
  entry: string | null;
}

export interface OrgLowRated {
  entry: string;
  question: string | null;
  down: number;
  up: number;
  examples: string[];
}

/**
 * Questions from this organization's sites in the last ORG_REVIEW_DAYS days that need a look: no
 * answer or "Did you mean", answers given with low confidence, and entries rated down more than
 * up. Questions marked done are hidden.
 */
export async function orgReview(ctx: OrgCtx): Promise<{ questions: OrgReviewQuestion[]; lowRated: OrgLowRated[]; totals: { questions: number; answered: number; up: number; down: number; leads: number } }> {
  const sql = db();
  const norm = sql.unsafe(normSql('l.question'));
  const questions = await sql<OrgReviewQuestion[]>`
    select ${norm} as norm, min(l.question) as question, count(*)::int as count, max(l.at) as last,
      case when bool_and(l.answer_kind = 'none') then 'none' else 'unsure' end as kind,
      max(l.faq_key) as entry
    from chat_logs l
    where l.org = ${ctx.org} and l.at > now() - make_interval(days => ${ORG_REVIEW_DAYS})
      and (l.answer_kind = 'none' or l.confidence < ${LOW_CONFIDENCE})
      and not exists (select 1 from chat_org_review_done d where d.org = ${ctx.org} and d.question_norm = ${norm})
    group by 1 having ${norm} <> '' order by count desc, last desc limit 50`;
  const lowRated = await sql<OrgLowRated[]>`
    select l.faq_key as entry, max(e.question) as question,
      count(*) filter (where l.rating = -1)::int as down, count(*) filter (where l.rating = 1)::int as up,
      (array_agg(l.question order by l.rated_at desc) filter (where l.rating = -1))[1:3] as examples
    from chat_logs l
      left join chat_kb_entries e on e.kb = l.kb and e.version = l.kb_version and e.key = l.faq_key
    where l.org = ${ctx.org} and l.faq_key is not null and l.rating is not null and l.rated_at > now() - make_interval(days => ${ORG_REVIEW_DAYS})
    group by l.faq_key
    having count(*) filter (where l.rating = -1) > 0 and count(*) filter (where l.rating = -1) >= count(*) filter (where l.rating = 1)
    order by down desc limit 50`;
  const [totals] = await sql<{ questions: number; answered: number; up: number; down: number; leads: number }[]>`
    select count(*)::int as questions, count(*) filter (where answer_kind <> 'none')::int as answered,
      count(*) filter (where rating = 1)::int as up, count(*) filter (where rating = -1)::int as down,
      (select count(*)::int from chat_leads where org = ${ctx.org} and status = 'confirmed' and created_at > now() - make_interval(days => ${ORG_REVIEW_DAYS})) as leads
    from chat_logs where org = ${ctx.org} and at > now() - make_interval(days => ${ORG_REVIEW_DAYS})`;
  return { questions, lowRated, totals };
}

export async function markOrgReviewed(ctx: OrgCtx, norm: string, done?: { kb: string; key: string }) {
  writable(ctx);
  const n = norm.trim().slice(0, 300);
  if (!n) return;
  await db()`insert into chat_org_review_done (org, question_norm, kb, entry_key, done_by)
    values (${ctx.org}, ${n}, ${done?.kb ?? null}, ${done?.key ?? null}, ${actor(ctx)})
    on conflict (org, question_norm) do update set kb = coalesce(excluded.kb, chat_org_review_done.kb),
      entry_key = coalesce(excluded.entry_key, chat_org_review_done.entry_key), done_by = excluded.done_by, done_at = now()`;
}

/** "Add this wording to...": a visitor's question becomes another way to ask an entry, in the draft. */
export async function addWording(ctx: OrgCtx, kb: OrgKb, key: string, wording: string, norm: string): Promise<{ ok: true } | { ok: false; error: string }> {
  writable(ctx);
  const { draft } = await orgEntry(ctx, kb, key);
  if (!draft) return { ok: false, error: 'No such entry.' };
  const w = wording.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!w) return { ok: false, error: 'Nothing to add.' };
  const also = [...(draft.also ?? [])];
  if (draft.question.toLowerCase() !== w.toLowerCase() && !also.some((a) => a.toLowerCase() === w.toLowerCase())) {
    if (also.length >= MAX_ALSO) return { ok: false, error: `That entry already has ${MAX_ALSO} other ways to ask it. Edit it to make room.` };
    also.push(w);
  }
  const r = await saveOrgEntry(ctx, kb, { key: draft.key, question: draft.question, also, answer: draft.answer, source: draft.source_path, tags: draft.tags, featured: draft.featured, sort: draft.sort }, false);
  if (!r.ok) return r;
  await markOrgReviewed(ctx, norm, { kb: kb.id, key });
  await audit(ctx, 'chat_wording_added', { kb: kb.key, key });
  return { ok: true };
}

// ---------- Leads ----------

export interface OrgLead {
  id: string;
  created_at: Date;
  kind: 'lead' | 'call';
  name: string;
  email: string;
  company: string | null;
  topic: string;
  note: string | null;
  site: string;
  question: string | null;
}

/** Confirmed leads from this organization's sites, newest first. */
export async function orgLeads(ctx: OrgCtx, limit = 500): Promise<OrgLead[]> {
  return db()<OrgLead[]>`
    select l.id, l.created_at, l.kind, l.name, l.email, l.company, l.topic, l.note, l.site, g.question
    from chat_leads l left join chat_logs g on g.id = l.log_id
    where l.org = ${ctx.org} and l.status = 'confirmed' order by l.created_at desc limit ${limit}`;
}

export async function exportOrgLeads(ctx: OrgCtx): Promise<string> {
  const leads = await orgLeads(ctx, 10_000);
  await audit(ctx, 'chat_leads_exported', { count: leads.length });
  return leadsCsv(leads);
}

// ---------- People ----------

export interface OrgMember {
  account_id: string;
  email: string | null;
  role: OrgRole;
  created_at: Date;
}

export async function orgMembers(ctx: OrgCtx): Promise<OrgMember[]> {
  const rows = await db()<{ account_id: string; role: OrgRole; created_at: Date }[]>`
    select account_id, role, created_at from chat_members where org = ${ctx.org} order by role, created_at`;
  return Promise.all(rows.map(async (r) => ({ ...r, email: await chatHost().accountEmail(r.account_id) })));
}

export async function orgInvites(ctx: OrgCtx) {
  return db()<{ id: string; email: string; role: OrgRole; created_at: Date; expires_at: Date }[]>`
    select id, email, role, created_at, expires_at from chat_invites
    where org = ${ctx.org} and accepted_at is null and revoked_at is null and expires_at > now() order by created_at desc`;
}

/** Invite someone by email. They accept by signing in with that address. */
export async function inviteMember(ctx: OrgCtx, emailIn: string, role: OrgRole): Promise<{ ok: true } | { ok: false; error: string }> {
  writable(ctx);
  ownerOnly(ctx);
  const email = emailIn.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return { ok: false, error: 'Enter a valid email address.' };
  if (!ORG_ROLES.includes(role)) return { ok: false, error: 'Choose owner or editor.' };
  const members = await orgMembers(ctx);
  if (members.some((m) => m.email?.toLowerCase() === email)) return { ok: false, error: 'That person is already a member.' };
  const token = randomToken();
  const sql = db();
  await sql.begin(async (tx) => {
    // A new invite replaces an open one to the same address
    await tx`update chat_invites set revoked_at = now() where org = ${ctx.org} and email = ${email} and accepted_at is null and revoked_at is null`;
    await tx`insert into chat_invites (org, email, role, token_hash, invited_by, expires_at)
      values (${ctx.org}, ${email}, ${role}, ${sha256(token)}, ${actor(ctx)}, now() + make_interval(days => ${INVITE_DAYS}))`;
  });
  await sendEmail(
    email,
    `You're invited to manage ${ctx.orgName}'s chat`,
    `${ctx.email} invited you to manage the website chat for ${ctx.orgName} as ${role === 'owner' ? 'an owner' : 'an editor'}.\n\n` +
      `Accept here, signing in with this email address (${email}):\n${siteUrl()}/chat-admin/invite/${token}\n\n` +
      `The link works once and expires in ${INVITE_DAYS} days. If you weren't expecting this, ignore it.`,
  );
  await audit(ctx, 'chat_member_invited', { email, role });
  return { ok: true };
}

export async function revokeInvite(ctx: OrgCtx, id: string) {
  writable(ctx);
  ownerOnly(ctx);
  const r = await db()`update chat_invites set revoked_at = now() where id = ${id} and org = ${ctx.org} and accepted_at is null and revoked_at is null`;
  if (r.count) await audit(ctx, 'chat_invite_revoked', { id });
}

async function ownerCount(ctx: OrgCtx) {
  const [r] = await db()<{ n: number }[]>`select count(*)::int as n from chat_members where org = ${ctx.org} and role = 'owner'`;
  return r.n;
}

export async function setMemberRole(ctx: OrgCtx, accountId: string, role: OrgRole): Promise<{ ok: true } | { ok: false; error: string }> {
  writable(ctx);
  ownerOnly(ctx);
  if (!ORG_ROLES.includes(role)) return { ok: false, error: 'Choose owner or editor.' };
  const [m] = await db()<{ role: OrgRole }[]>`select role from chat_members where org = ${ctx.org} and account_id = ${accountId}`;
  if (!m) return { ok: false, error: 'No such member.' };
  if (m.role === 'owner' && role !== 'owner' && (await ownerCount(ctx)) <= 1) return { ok: false, error: 'An organization needs at least one owner.' };
  await db()`update chat_members set role = ${role} where org = ${ctx.org} and account_id = ${accountId}`;
  await audit(ctx, 'chat_member_role', { account: accountId, role });
  return { ok: true };
}

export async function removeMember(ctx: OrgCtx, accountId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  writable(ctx);
  ownerOnly(ctx);
  const [m] = await db()<{ role: OrgRole }[]>`select role from chat_members where org = ${ctx.org} and account_id = ${accountId}`;
  if (!m) return { ok: false, error: 'No such member.' };
  if (m.role === 'owner' && (await ownerCount(ctx)) <= 1) return { ok: false, error: 'An organization needs at least one owner.' };
  await db()`delete from chat_members where org = ${ctx.org} and account_id = ${accountId}`;
  await audit(ctx, 'chat_member_removed', { account: accountId });
  return { ok: true };
}

/** The invitation behind a link, while it can still be accepted. */
export async function inviteByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [i] = await db()<{ id: string; org: string; org_name: string; email: string; role: OrgRole }[]>`
    select i.id, i.org, o.name as org_name, i.email, i.role from chat_invites i join chat_orgs o on o.key = i.org and o.active
    where i.token_hash = ${sha256(token)} and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()`;
  return i ?? null;
}

/** Accept with the signed-in account, which must have the invited address. Works once. */
export async function acceptInvite(token: string, account: { id: string; emails: string[] }): Promise<{ ok: true; org: string } | { ok: false; error: string }> {
  const i = await inviteByToken(token);
  if (!i) return { ok: false, error: 'This invitation has expired, was used already or was withdrawn. Ask for a new one.' };
  if (!account.emails.map((e) => e.toLowerCase()).includes(i.email)) {
    return { ok: false, error: `This invitation is for ${i.email}. Sign in with that address to accept it.` };
  }
  const done = await db().begin(async (tx) => {
    const used = await tx`update chat_invites set accepted_at = now() where id = ${i.id} and accepted_at is null and revoked_at is null and expires_at > now()`;
    if (!used.count) return false;
    await tx`insert into chat_members (org, account_id, role, added_by) values (${i.org}, ${account.id}, ${i.role}, ${`invite:${i.id}`})
      on conflict (org, account_id) do update set role = excluded.role`;
    return true;
  });
  if (!done) return { ok: false, error: 'This invitation was used already.' };
  await logEvent('chat_invite_accepted', { org: i.org, role: i.role }, { accountId: account.id });
  return { ok: true, org: i.org };
}
