'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { TransactionSql } from 'postgres';
import { db, logEvent } from '@/lib/server/db';
import { currentAccount, requireRecentSignIn } from '@/lib/server/session';
import { isUuid } from '@/lib/server/api';
import { accountForEmail } from '@/lib/server/accounts';
import { EMAIL_RE } from '@/lib/server/newsletter';
import { SITE_URL } from '@/lib/server/config';
import { sendEmail } from '@/lib/server/email';
import { securityEvent } from '@/lib/server/alerts';
import { formatAddress, getProfile } from '@/lib/server/profile';
import {
  canManageContacts,
  canReview,
  deleteEvidenceFile,
  emailClientContacts,
  getEngagement,
  assessorsFor,
  getEvidence,
  getObligationRatings,
  getRatings,
  getReport,
  getRequests,
  linkEvidenceToRequestErl,
  isStaffEmail,
  logActivity,
  portalUrl,
  seesAll,
  staffRole,
  type ReportContent,
} from '@/lib/server/workbench';
import {
  cleanIntake,
  defaultTarget,
  engagementStatuses,
  flagsFor,
  flagInfo,
  prefillFromSelf,
  priorityFor,
  rollup,
  EVIDENCE_REQUIRED_AT,
  type EngagementStatus,
} from '@/content/workbench';
import { frameworkFor, ratedCategories } from '@/content/frameworks';
import {
  cleanObligations,
  erlForScope,
  evidenceIndex,
  fromMaturity,
  isObligation,
  isReqStatus,
  obligationView,
  relatedForCsf,
  requirements as obligationRequirements,
  staffHours,
  type ObligationKey,
} from '@/content/obligations';
import { SCF_VERSION, scfEvidenceById } from '@/content/scf';
import { obligationsOf } from '@/content/obligation-keys';
import { assessmentType, isAssessmentType, type AssessmentType } from '@/content/engagement-types';
import { CONSENT_TEXT, CONSENT_VERSION, SELF_FRAMEWORK, cleanAnswers, cleanProfile, functions, isComplete } from '@/content/self-assessment';
import { completeAssessment, getAssessment, getRegistration, reopenForEdit, startGuidedAssessment, type AssessmentRow } from '@/lib/server/assessments';
import { addPartnerStaffMember, parseDomains, partnerRole, putPartnerLogo, sendPartnerInvite, setPartnerStaffMember } from '@/lib/server/partners';
import { detectType } from '@/lib/server/filetype';
import type { Answers, Profile, Tier } from '@/content/self-assessment';

const str = (v: FormDataEntryValue | null, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const date = (v: FormDataEntryValue | null) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

async function staff() {
  const account = await currentAccount();
  const role = await staffRole(account);
  if (!account || !role) throw new Error('Not authorized');
  return { account, role };
}

async function staffOn(engagementId: unknown) {
  const ctx = await staff();
  if (!isUuid(engagementId)) throw new Error('Not found');
  const e = await getEngagement(engagementId);
  if (!e) throw new Error('Not found');
  if (!seesAll(ctx.role) && e.lead_account_id !== ctx.account.id) throw new Error('Not found');
  return { ...ctx, e };
}

/** True when the item ID belongs to the engagement's assessment type. */
const hasItem = (e: { assessment_type: string }, id: string) => frameworkFor(e.assessment_type).items.some((s) => s.id === id);

const ePath = (id: string, tab = '') => `/workbench/e/${id}${tab ? `/${tab}` : ''}`;

/* ---------- Clients ---------- */

export async function createClient(form: FormData) {
  await staff();
  const name = str(form.get('name'), 160);
  if (!name) redirect('/workbench/clients?error=name');
  const [c] = await db()<{ id: string }[]>`
    insert into clients (name, website, industry) values (${name}, ${str(form.get('website'), 200) || null}, ${str(form.get('industry'), 120) || null})
    returning id`;
  redirect(`/workbench/clients/${c.id}`);
}

/** Contacts get portal access, so only admins, leads, or the lead on one of the client's engagements may change them. */
async function contactManager(clientId: unknown) {
  const ctx = await staff();
  if (!isUuid(clientId)) throw new Error('Not found');
  if (!(await canManageContacts(ctx.account.id, ctx.role, clientId))) throw new Error('Not authorized');
  return { ...ctx, clientId };
}

export async function addContact(form: FormData) {
  const { account, clientId } = await contactManager(form.get('client_id'));
  const email = str(form.get('email'), 254).toLowerCase();
  if (!EMAIL_RE.test(email)) redirect(`/workbench/clients/${clientId}?error=email`);
  if (await isStaffEmail(email)) redirect(`/workbench/clients/${clientId}?error=staff`);
  const accountId = await accountForEmail(email, str(form.get('name'), 120) || null);
  const name = str(form.get('name'), 120);
  if (name) await db()`update accounts set name = coalesce(name, ${name}) where id = ${accountId}`;
  await db()`
    insert into client_contacts (client_id, account_id, title, is_primary)
    values (${clientId}, ${accountId}, ${str(form.get('title'), 120) || null}, ${form.get('is_primary') === 'on'})
    on conflict (client_id, account_id) do update set title = excluded.title, is_primary = excluded.is_primary`;
  await logEvent('client_contact_added', { clientId, contact: accountId }, { accountId: account.id, actor: account.email });
  if (form.get('invite') === 'on') {
    const [c] = await db()<{ name: string }[]>`select name from clients where id = ${clientId}`;
    await sendEmail(
      email,
      `Your Emruz client portal`,
      `Hello${name ? ` ${name.split(' ')[0]}` : ''},\n\n${account.name || 'The Emruz team'} has given you access to the Emruz client portal for ${c.name}. You can share evidence and view your assessment reports there.\n\nSign in with this email address: ${SITE_URL}/signin?method=email&next=/portal\n\nEmruz`,
    ).catch((e) => console.error('invite email failed', e));
  }
  revalidatePath(`/workbench/clients/${clientId}`);
}

export async function removeContact(form: FormData) {
  const { account, clientId } = await contactManager(form.get('client_id'));
  const accountId = form.get('account_id');
  if (!isUuid(accountId)) return;
  const removed = await db()`delete from client_contacts where client_id = ${clientId} and account_id = ${accountId} returning account_id`;
  if (removed.length) await logEvent('client_contact_removed', { clientId, contact: accountId }, { accountId: account.id, actor: account.email });
  revalidatePath(`/workbench/clients/${clientId}`);
}

/* ---------- Engagements ---------- */

/** Create an engagement with a rating row per CSF subcategory, pre-filled from a self-assessment if given. */
async function newEngagement(o: {
  clientId: string;
  type: AssessmentType;
  title: string;
  lead: string;
  ig: Tier;
  start: string | null;
  due: string | null;
  selfId: string | null;
  actor: { id: string; email: string };
}) {
  const fw = frameworkFor(o.type);
  const [e] = await db()<{ id: string }[]>`
    insert into engagements (client_id, kind, assessment_type, title, lead_account_id, target_ig, start_date, due_date, created_by, self_assessment_id)
    values (${o.clientId}, 'assessment', ${o.type}, ${o.title}, ${o.lead}, ${o.ig}, ${o.start}, ${o.due}, ${o.actor.id}, ${fw.usesProfile ? o.selfId : null})
    returning id`;
  const target = fw.usesProfile ? defaultTarget(o.ig) : 3;
  let prefill: Record<string, number> = {};
  if (o.selfId && fw.usesProfile) {
    const [s] = await db()<{ answers: Answers; profile: Profile; target_ig: Tier | null }[]>`
      select answers, profile, target_ig from assessments
      where id = ${o.selfId} and status = 'completed' and deleted_at is null and framework = ${SELF_FRAMEWORK}`;
    if (s) {
      prefill = prefillFromSelf(s.answers, s.profile, s.target_ig ?? o.ig);
      // Carry the obligations the client chose in the self-assessment.
      await db()`update engagements set obligations = ${obligationsOf(s.profile)} where id = ${e.id}`;
    }
  }
  const rows = fw.items.map((s) => ({
    engagement_id: e.id,
    subcategory: s.id,
    target_level: target,
    current_level: prefill[s.id] ?? null,
    prefilled: s.id in prefill,
  }));
  await db()`insert into engagement_ratings ${db()(rows, 'engagement_id', 'subcategory', 'target_level', 'current_level', 'prefilled')}`;
  // Standard document requests for this assessment type
  const docs = assessmentType(o.type).documents.map((text) => ({ engagement_id: e.id, text, created_by: o.actor.id }));
  if (docs.length) await db()`insert into evidence_requests ${db()(docs, 'engagement_id', 'text', 'created_by')}`;
  await logActivity(e.id, o.actor.email, 'created', { type: o.type, prefilled: Object.keys(prefill).length, requests: docs.length });
  return e.id;
}

/** A contact's profile, for starting an engagement from them. Staff only. */
export async function contactForEngagement(id: string) {
  await staff();
  if (!isUuid(id)) return null;
  const p = await getProfile(id);
  if (!p) return null;
  const [match] = p.company
    ? await db()<{ id: string }[]>`select id from clients where lower(name) = lower(${p.company}) limit 1`
    : [];
  return {
    id: p.id,
    name: p.name,
    job_title: p.job_title,
    email: p.email,
    company: p.company,
    phone_mobile: p.phone_mobile,
    phone_work: p.phone_work,
    addresses: p.addresses.map((a) => ({ label: a.label, text: formatAddress(a), is_default: a.is_default })),
    clientId: match?.id ?? null,
  };
}

/**
 * A self-assessment picked when starting an engagement must be one this staff member may see,
 * as selfOn checks (#76, review inj-2): its answers and obligations are copied in.
 */
async function selfForEngagement(ctx: { account: { id: string }; role: string | null }, id: unknown): Promise<string | null> {
  if (!isUuid(id)) return null;
  const [s] = await db()<{ assigned_to: string | null }[]>`
    select assigned_to from assessments where id = ${id} and deleted_at is null`;
  if (!s || (!seesAll(ctx.role) && s.assigned_to !== ctx.account.id)) throw new Error('Not found');
  return id;
}

export async function createEngagement(form: FormData) {
  const { account, role } = await staff();
  let clientId = form.get('client_id');
  const newClient = str(form.get('new_client'), 160);
  const contactId = form.get('contact_id');
  const contact = isUuid(contactId) ? await getProfile(contactId) : null;
  if (newClient) {
    // Reuse a client with the same name rather than making a duplicate
    const [found] = await db()<{ id: string }[]>`select id from clients where lower(name) = lower(${newClient}) limit 1`;
    const [c] = found ? [found] : await db()<{ id: string }[]>`insert into clients (name) values (${newClient}) returning id`;
    clientId = c.id;
  }
  if (!isUuid(clientId)) redirect('/workbench/new?error=client');
  if (contact && form.get('contact_portal') === 'on' && !(await isStaffEmail(contact.email))) {
    const [hasPrimary] = await db()`select 1 from client_contacts where client_id = ${clientId} and is_primary limit 1`;
    await db()`
      insert into client_contacts (client_id, account_id, title, is_primary) values (${clientId}, ${contact.id}, ${contact.job_title}, ${!hasPrimary})
      on conflict (client_id, account_id) do nothing`;
    await logEvent('client_contact_added', { clientId, contact: contact.id }, { accountId: account.id, actor: account.email });
  }
  const ig = (Number(form.get('target_ig')) || 2) as Tier;
  const lead = form.get('lead');
  const selfId = form.get('self_assessment_id');
  const typeIn = form.get('assessment_type');
  const type: AssessmentType = isAssessmentType(typeIn) ? typeIn : 'security';
  const id = await newEngagement({
    clientId,
    type,
    title: str(form.get('title'), 200) || assessmentType(type).title,
    lead: isUuid(lead) ? lead : account.id,
    ig: [1, 2, 3].includes(ig) ? ig : 2,
    start: date(form.get('start_date')),
    due: date(form.get('due_date')),
    selfId: await selfForEngagement({ account, role }, selfId),
    actor: account,
  });
  if (contact) {
    // Start the intake from the contact's profile
    const intake: Record<string, string> = {};
    if (contact.name) intake.sponsor = [contact.name, contact.job_title].filter(Boolean).join(', ');
    if (contact.addresses.length) intake.locations = contact.addresses.map((a) => `${a.label ? `${a.label}: ` : ''}${formatAddress(a).replace(/\n/g, ', ')}`).join('\n');
    if (Object.keys(intake).length) await db()`update engagements set intake = intake || ${db().json(intake)} where id = ${id}`;
    await logActivity(id, account.email, 'started_from_contact', { contact: contact.email });
  }
  redirect(ePath(id));
}

/* ---------- Self-assessments ---------- */

async function selfOn(id: unknown) {
  const ctx = await staff();
  if (!isUuid(id)) throw new Error('Not found');
  const [a] = await db()<{ id: string; account_id: string; assigned_to: string | null; status: string; target_ig: Tier | null; followed_up_at: Date | null; deleted_at: Date | null }[]>`
    select id, account_id, assigned_to, status, target_ig, followed_up_at, deleted_at from assessments where id = ${id}`;
  if (!a || (!seesAll(ctx.role) && a.assigned_to !== ctx.account.id)) throw new Error('Not found');
  return { ...ctx, a };
}

export async function assignSelf(form: FormData) {
  const { role, a } = await selfOn(form.get('id'));
  if (!seesAll(role)) throw new Error('Not authorized');
  const to = form.get('assigned_to');
  await db()`update assessments set assigned_to = ${isUuid(to) ? to : null} where id = ${a.id}`;
  revalidatePath('/workbench/self');
  revalidatePath(`/workbench/self/${a.id}`);
}

export async function toggleSelfFollowUp(form: FormData) {
  const { account, a } = await selfOn(form.get('id'));
  await db()`
    update assessments set
      followed_up_at = ${a.followed_up_at ? null : new Date()},
      followed_up_by = ${a.followed_up_at ? null : account.email}
    where id = ${a.id}`;
  revalidatePath('/workbench/self');
  revalidatePath(`/workbench/self/${a.id}`);
}

/** Turn a completed self-assessment into an engagement: client, portal contact and pre-filled ratings. */
export async function engagementFromSelf(form: FormData) {
  const { account, a } = await selfOn(form.get('id'));
  if (a.status !== 'completed' || a.deleted_at) redirect(`/workbench/self/${a.id}?error=incomplete`);
  const [existing] = await db()<{ id: string }[]>`select id from engagements where self_assessment_id = ${a.id} limit 1`;
  if (existing) redirect(ePath(existing.id));
  const [reg] = await db()<{ company: string; job_title: string | null }[]>`
    select company, job_title from assessment_registrations where account_id = ${a.account_id}`;
  const company = reg?.company?.trim() || 'New client';
  let [client] = await db()<{ id: string }[]>`select id from clients where lower(name) = lower(${company}) limit 1`;
  if (!client) [client] = await db()<{ id: string }[]>`insert into clients (name) values (${company}) returning id`;
  await db()`
    insert into client_contacts (client_id, account_id, title, is_primary) values (${client.id}, ${a.account_id}, ${reg?.job_title ?? null}, true)
    on conflict (client_id, account_id) do nothing`;
  const id = await newEngagement({
    clientId: client.id,
    type: 'security',
    title: assessmentType('security').title,
    lead: a.assigned_to ?? account.id,
    ig: a.target_ig ?? 2,
    start: null,
    due: null,
    selfId: a.id,
    actor: account,
  });
  if (!a.followed_up_at) await db()`update assessments set followed_up_at = now(), followed_up_by = ${account.email} where id = ${a.id}`;
  redirect(ePath(id));
}

export async function updateEngagement(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const status = str(form.get('status'), 20) as EngagementStatus;
  const lead = form.get('lead');
  const ig = Number(form.get('target_ig'));
  await db()`
    update engagements set
      title = ${str(form.get('title'), 200) || e.title},
      status = ${engagementStatuses.includes(status) ? status : e.status},
      lead_account_id = ${isUuid(lead) ? lead : e.lead_account_id},
      target_ig = ${[1, 2, 3].includes(ig) ? ig : e.target_ig},
      start_date = ${date(form.get('start_date'))},
      due_date = ${date(form.get('due_date'))},
      updated_at = now()
    where id = ${e.id}`;
  if (status && status !== e.status) await logActivity(e.id, account.email, 'status', { from: e.status, to: status });
  else await logActivity(e.id, account.email, 'details_updated');
  revalidatePath(ePath(e.id));
}

export async function saveIntake(id: string, data: unknown) {
  const { account, e } = await staffOn(id);
  const intake = cleanIntake(data, e.assessment_type);
  await db()`update engagements set intake = ${db().json(intake as never)}, updated_at = now() where id = ${e.id}`;
  await db()`
    insert into engagement_events (engagement_id, actor, kind)
    select ${e.id}, ${account.email}, 'intake_saved'
    where not exists (select 1 from engagement_events where engagement_id = ${e.id} and kind = 'intake_saved' and created_at > now() - interval '30 minutes')`;
  return { ok: true };
}

export async function saveSummary(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  await db()`update engagements set summary = ${str(form.get('summary'), 10000)}, updated_at = now() where id = ${e.id}`;
  await logActivity(e.id, account.email, 'summary_saved');
  revalidatePath(ePath(e.id, 'report'));
}

/* ---------- Ratings ---------- */

const level = (v: unknown) => (v === null || v === '' ? null : Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 5 ? Number(v) : undefined);

export async function saveRating(
  id: string,
  subcategory: string,
  patch: {
    current_level?: unknown;
    target_level?: unknown;
    na?: unknown;
    na_reason?: unknown;
    notes?: unknown;
    recommendation?: unknown;
    override_reason?: unknown;
    confirm?: boolean;
  },
) {
  const { account, e } = await staffOn(id);
  if (!hasItem(e, subcategory)) throw new Error('Unknown item');
  const t = (v: unknown) => (typeof v === 'string' ? v.slice(0, 5000) : null);
  const cur = 'current_level' in patch ? level(patch.current_level) : undefined;
  const tgt = 'target_level' in patch ? level(patch.target_level) : undefined;
  await db()`
    insert into engagement_ratings (engagement_id, subcategory, updated_by) values (${e.id}, ${subcategory}, ${account.id})
    on conflict (engagement_id, subcategory) do nothing`;
  await db()`
    update engagement_ratings set
      current_level = ${cur === undefined ? db()`current_level` : cur},
      target_level = ${tgt === undefined ? db()`target_level` : tgt},
      na = ${'na' in patch ? !!patch.na : db()`na`},
      na_reason = ${'na_reason' in patch ? t(patch.na_reason) : db()`na_reason`},
      notes = ${'notes' in patch ? t(patch.notes) : db()`notes`},
      recommendation = ${'recommendation' in patch ? t(patch.recommendation) : db()`recommendation`},
      override_reason = ${'override_reason' in patch ? t(patch.override_reason) : db()`override_reason`},
      prefilled = ${cur !== undefined || patch.confirm ? false : db()`prefilled`},
      updated_by = ${account.id}, updated_at = now()
    where engagement_id = ${e.id} and subcategory = ${subcategory}`;
  if (e.status === 'intake') {
    await db()`update engagements set status = 'fieldwork' where id = ${e.id} and status = 'intake'`;
    await logActivity(e.id, account.email, 'status', { from: 'intake', to: 'fieldwork' });
  }
  return { ok: true };
}

/* ---------- Evidence ---------- */

export async function addEvidenceLink(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const url = str(form.get('url'), 2000);
  if (!/^https:\/\//i.test(url)) redirect(`${ePath(e.id, 'evidence')}?error=url`);
  const title = str(form.get('title'), 200) || url;
  const sub = str(form.get('subcategory'), 20);
  const rid = form.get('request_id');
  // One transaction, as the upload route does, so a link never half-answers a request
  await db().begin(async (tx) => {
    const [ev] = await tx<{ id: string }[]>`
      insert into evidence (engagement_id, kind, title, url, uploaded_by) values (${e.id}, 'link', ${title}, ${url}, ${account.id}) returning id`;
    if (hasItem(e, sub)) await tx`insert into evidence_links (evidence_id, subcategory) values (${ev.id}, ${sub}) on conflict do nothing`;
    if (isUuid(rid)) {
      await tx`update evidence set request_id = ${rid} where id = ${ev.id} and exists (select 1 from evidence_requests where id = ${rid} and engagement_id = ${e.id})`;
      await linkEvidenceToRequestErl(ev.id, rid, e.id, tx);
      await tx`update evidence_requests set status = 'received' where id = ${rid} and engagement_id = ${e.id} and status = 'open'`;
    }
  });
  await logActivity(e.id, account.email, 'evidence_added', { title, kind: 'link' });
  revalidatePath(ePath(e.id, 'evidence'));
}

export async function setEvidenceLink(id: string, evidenceId: string, subcategory: string, on: boolean) {
  const { e } = await staffOn(id);
  if (!isUuid(evidenceId) || !hasItem(e, subcategory)) throw new Error('Not found');
  const [ev] = await db()`select 1 from evidence where id = ${evidenceId} and engagement_id = ${e.id}`;
  if (!ev) throw new Error('Not found');
  if (on) await db()`insert into evidence_links (evidence_id, subcategory) values (${evidenceId}, ${subcategory}) on conflict do nothing`;
  else await db()`delete from evidence_links where evidence_id = ${evidenceId} and subcategory = ${subcategory}`;
  return { ok: true };
}

/** Link an evidence item to an SCF Evidence Request List item, so it counts for every requirement that item supports. */
export async function linkEvidenceErl(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const evId = form.get('evidence_id');
  const erl = str(form.get('erl_id'), 40);
  if (!isUuid(evId) || !scfEvidenceById.has(erl)) return;
  const [ev] = await db()`select 1 from evidence where id = ${evId} and engagement_id = ${e.id}`;
  if (!ev) return;
  if (form.get('remove') === '1') {
    await db().begin(async (tx) => {
      const removed = await tx`delete from evidence_erl_links where evidence_id = ${evId} and erl_id = ${erl} returning erl_id`;
      // Reopen the request when the removed link answered it and nothing answers it any more
      if (removed.length) await reopenUnanswered(tx, e.id, { erlIds: [erl] });
    });
  } else {
    await db()`insert into evidence_erl_links (evidence_id, erl_id) values (${evId}, ${erl}) on conflict do nothing`;
    await db()`update evidence_requests set status = 'received' where engagement_id = ${e.id} and erl_id = ${erl} and status = 'open'`;
  }
  await logActivity(e.id, account.email, 'evidence_erl_linked', { erl, remove: form.get('remove') === '1' });
  revalidatePath(ePath(e.id, 'evidence'));
}

/**
 * Reopen received requests that no evidence answers any more: those the given evidence was
 * filed against (requestIds) or answered through an ERL item (erlIds). Requests staff marked
 * received by hand (closed_at set) are left as they are.
 */
async function reopenUnanswered(tx: TransactionSql, engagementId: string, o: { requestIds?: string[]; erlIds?: string[] }) {
  const requestIds = o.requestIds ?? [];
  const erlIds = o.erlIds ?? [];
  if (!requestIds.length && !erlIds.length) return;
  await tx`
    update evidence_requests r set status = 'open', closed_at = null
    where r.engagement_id = ${engagementId} and r.status = 'received' and r.closed_at is null
      and (r.id = any(${requestIds}::uuid[]) or r.erl_id = any(${erlIds}::text[]))
      and not exists (select 1 from evidence v where v.request_id = r.id)
      and (r.erl_id is null or not exists (
        select 1 from evidence_erl_links x join evidence v on v.id = x.evidence_id
        where x.erl_id = r.erl_id and v.engagement_id = ${engagementId}))`;
}

export async function deleteEvidence(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const evId = form.get('evidence_id');
  if (!isUuid(evId)) return;
  const ev = await db().begin(async (tx) => {
    const erlIds = (await tx<{ erl_id: string }[]>`select erl_id from evidence_erl_links where evidence_id = ${evId}`).map((r) => r.erl_id);
    const [gone] = await tx<{ blob_key: string | null; title: string; request_id: string | null }[]>`
      delete from evidence where id = ${evId} and engagement_id = ${e.id} returning blob_key, title, request_id`;
    // Reopen the requests it answered that nothing else answers (#76, review logicB-1)
    if (gone) await reopenUnanswered(tx, e.id, { requestIds: gone.request_id ? [gone.request_id] : [], erlIds });
    return gone;
  });
  if (ev?.blob_key) await deleteEvidenceFile(ev.blob_key);
  if (ev) await logActivity(e.id, account.email, 'evidence_deleted', { title: ev.title });
  revalidatePath(ePath(e.id, 'evidence'));
}

export async function createRequest(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const text = str(form.get('text'), 2000);
  if (!text) return;
  const sub = str(form.get('subcategory'), 20);
  await db()`
    insert into evidence_requests (engagement_id, subcategory, text, created_by)
    values (${e.id}, ${hasItem(e, sub) ? sub : null}, ${text}, ${account.id})`;
  await logActivity(e.id, account.email, 'request_created', { text: text.slice(0, 120), subcategory: sub || null });
  if (form.get('notify') === 'on') {
    const sent = await emailClientContacts(
      e.client_id,
      `Evidence requested: ${e.title}`,
      (n) => `Hi ${n},\n\nFor your ${e.title}, we need:\n\n${text}\n\nPlease upload it or share a link in the client portal:\n${portalUrl(e.id)}\n\nThank you,\n${account.name || 'Emruz'}`,
    );
    if (sent.length) await logActivity(e.id, account.email, 'request_emailed', { to: sent });
  }
  revalidatePath(ePath(e.id, 'evidence'));
}

export async function setRequestStatus(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const rid = form.get('request_id');
  const status = str(form.get('status'), 20);
  if (!isUuid(rid) || !['open', 'received', 'closed'].includes(status)) return;
  await db()`
    update evidence_requests set status = ${status}, closed_at = ${status === 'open' ? null : new Date()}
    where id = ${rid} and engagement_id = ${e.id}`;
  await logActivity(e.id, account.email, 'request_status', { status });
  revalidatePath(ePath(e.id, 'evidence'));
}

/* ---------- Obligations (#73) ---------- */

/** Obligation views to show on the report. */
export async function setObligations(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const obligations = cleanObligations(form.getAll('obligation'));
  await db()`update engagements set obligations = ${obligations}, updated_at = now() where id = ${e.id}`;
  await logActivity(e.id, account.email, 'obligations_set', { obligations });
  revalidatePath(ePath(e.id));
  revalidatePath(ePath(e.id, 'obligations'));
}

/** Assessor status for one requirement; "auto" goes back to the status from the CSF ratings. */
export async function setObligationRating(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const obligation = form.get('obligation');
  const requirement = str(form.get('requirement'), 40);
  const status = form.get('status');
  if (!isObligation(obligation) || !obligationRequirements[obligation].some((r) => r.id === requirement)) return;
  if (status === 'auto') {
    await db()`delete from obligation_ratings where engagement_id = ${e.id} and obligation = ${obligation} and requirement = ${requirement}`;
  } else if (isReqStatus(status)) {
    const note = str(form.get('note'), 1000) || null;
    await db()`
      insert into obligation_ratings (engagement_id, obligation, requirement, status, note, updated_by)
      values (${e.id}, ${obligation}, ${requirement}, ${status}, ${note}, ${account.id})
      on conflict (engagement_id, obligation, requirement)
      do update set status = excluded.status, note = excluded.note, updated_by = excluded.updated_by, updated_at = now()`;
  } else return;
  await logActivity(e.id, account.email, 'obligation_rated', { obligation, requirement, status });
  revalidatePath(ePath(e.id, 'obligations'));
}

/**
 * Raise evidence requests from the SCF Evidence Request List: items that support
 * the CSF Categories assessed (or all, before any rating) and the chosen obligations.
 * Skips items already requested. Request text is the SCF wording, unchanged.
 */
export async function raiseErlRequests(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  if (frameworkFor(e.assessment_type).type !== 'security') return;
  const [ratings, existing] = await Promise.all([getRatings(e.id), getRequests(e.id)]);
  const rated = ratedCategories(Object.values(ratings));
  const cats = rated.length ? rated : frameworkFor(e.assessment_type).categories.map((c) => c.id);
  const have = new Set(existing.map((r) => r.erl_id).filter(Boolean));
  const todo = erlForScope(cats, cleanObligations(e.obligations)).filter((id) => !have.has(id));
  // One statement; the count is what was inserted, so a double submit adds and emails nothing.
  const texts = todo.map((id) => `${scfEvidenceById.get(id)!.artifact}: ${scfEvidenceById.get(id)!.description}`);
  const added = todo.length
    ? await db()<{ id: string }[]>`
        insert into evidence_requests (engagement_id, erl_id, text, created_by)
        select ${e.id}, x.erl_id, x.text, ${account.id} from unnest(${todo}::text[], ${texts}::text[]) as x(erl_id, text)
        on conflict (engagement_id, erl_id) where erl_id is not null do nothing
        returning id`
    : [];
  const count = added.length;
  await logActivity(e.id, account.email, 'erl_requests_created', { count });
  if (count && form.get('notify') === 'on') {
    const sent = await emailClientContacts(
      e.client_id,
      `Evidence requested: ${e.title}`,
      (n) => `Hi ${n},\n\nFor your ${e.title}, we've listed ${count} items of evidence we need. One document can answer several requests.\n\nPlease upload them or share links in the client portal:\n${portalUrl(e.id)}\n\nThank you,\n${account.name || 'Emruz'}`,
    );
    if (sent.length) await logActivity(e.id, account.email, 'request_emailed', { to: sent });
  }
  revalidatePath(ePath(e.id, 'evidence'));
}

/* ---------- Reports ---------- */

export async function generateReport(form: FormData) {
  const { account, e } = await staffOn(form.get('id'));
  const [ratings, evidence, overrides, assessors, requests] = await Promise.all([
    getRatings(e.id),
    getEvidence(e.id),
    getObligationRatings(e.id),
    assessorsFor(e.id),
    getRequests(e.id),
  ]);
  const bySub = new Map<string, typeof evidence>();
  for (const ev of evidence) for (const s of ev.subcategories) bySub.set(s, [...(bySub.get(s) ?? []), ev]);

  const fw = frameworkFor(e.assessment_type);
  const content: ReportContent = {
    generatedAt: new Date().toISOString(),
    assessmentType: fw.type,
    client: e.client_name,
    title: e.title,
    assessor: e.lead_name || e.lead_email,
    period: { start: e.start_date, end: e.due_date },
    targetIg: e.target_ig,
    summary: e.summary,
    intake: e.intake,
    rollup: rollup(ratings, fw),
    findings: fw.items.map((s) => {
      const r = ratings[s.id];
      const evs = bySub.get(s.id) ?? [];
      return {
        id: s.id,
        category: s.category,
        text: s.text,
        current: r?.na ? null : (r?.current_level ?? null),
        target: r?.na ? null : (r?.target_level ?? null),
        na: !!r?.na,
        naReason: r?.na_reason ?? null,
        priority: r?.na ? null : priorityFor(r?.current_level ?? null, r?.target_level ?? null),
        notes: r?.notes ?? null,
        recommendation: r?.recommendation ?? null,
        unverified: !r?.na && (r?.current_level ?? 0) >= EVIDENCE_REQUIRED_AT && evs.length === 0,
        overrideReason: r?.override_reason ?? null,
        evidence: evs.map((x) => ({ id: x.id, title: x.title, kind: x.kind })),
        related: fw.crosswalk ? relatedForCsf(s.id) : {},
      };
    }),
    flags: fw.items
      .map((s) => ({ id: s.id, flags: flagsFor(ratings[s.id], (bySub.get(s.id) ?? []).length) }))
      .filter((f) => f.flags.length),
    evidenceIndex: evidence.map((x) => ({
      id: x.id,
      title: x.title,
      kind: x.kind,
      filename: x.filename,
      fromClient: x.from_client,
      subcategories: x.subcategories,
      erl: x.erl_ids,
    })),
    assessors,
  };
  if (fw.type === 'security') {
    const obligations: ObligationKey[] = cleanObligations(e.obligations);
    const csf = fromMaturity(Object.values(ratings));
    const ev = evidenceIndex(evidence);
    content.obligations = obligations.map((k) => obligationView(k, csf, ev, overrides[k] ?? {}));
    content.scfVersion = SCF_VERSION;
    // Same scope as the ERL requests (raiseErlRequests)
    const inScope = ratedCategories(Object.values(ratings));
    content.staffHours = staffHours({ categories: inScope.length || fw.categories.length, evidenceRequests: requests.length, obligations: obligations.length });
  }
  const [{ v }] = await db()<{ v: number }[]>`select coalesce(max(version), 0) + 1 as v from reports where engagement_id = ${e.id}`;
  const [r] = await db()<{ id: string }[]>`
    insert into reports (engagement_id, version, content, created_by) values (${e.id}, ${v}, ${db().json(content as never)}, ${account.id})
    returning id`;
  await logActivity(e.id, account.email, 'report_generated', { version: v, flags: content.flags.length });
  redirect(`${ePath(e.id, 'report')}/${r.id}`);
}

async function reportOn(form: FormData) {
  const ctx = await staffOn(form.get('id'));
  const rid = form.get('report_id');
  if (!isUuid(rid)) throw new Error('Not found');
  const r = await getReport(rid);
  if (!r || r.engagement_id !== ctx.e.id) throw new Error('Not found');
  return { ...ctx, r };
}

export async function submitReport(form: FormData) {
  const { account, e, r } = await reportOn(form);
  if (r.status !== 'draft' && r.status !== 'changes_requested') return;
  await db()`update reports set status = 'in_review', submitted_at = now() where id = ${r.id}`;
  await db()`update engagements set status = 'review' where id = ${e.id} and status in ('intake', 'fieldwork')`;
  await logActivity(e.id, account.email, 'report_submitted', { version: r.version });
  revalidatePath(`${ePath(e.id, 'report')}/${r.id}`);
}

export async function reviewReport(form: FormData) {
  const { account, role, e, r } = await reportOn(form);
  if (!canReview(role) || r.status !== 'in_review') redirect(`${ePath(e.id, 'report')}/${r.id}?error=review`);
  // Reviewer must not be the author, unless an admin is working alone
  if (r.created_by === account.id && role !== 'admin') redirect(`${ePath(e.id, 'report')}/${r.id}?error=self`);
  const decision = form.get('decision') === 'approve' ? 'approved' : 'changes_requested';
  const note = str(form.get('note'), 4000) || null;
  const blocking = r.content.flags.filter((f) => f.flags.some((x) => flagInfo[x as keyof typeof flagInfo]?.blocks));
  if (decision === 'approved' && blocking.length && !note) redirect(`${ePath(e.id, 'report')}/${r.id}?error=flags`);
  await db()`update reports set status = ${decision}, reviewed_by = ${account.id}, reviewed_at = now(), review_note = ${note} where id = ${r.id}`;
  await logActivity(e.id, account.email, decision === 'approved' ? 'report_approved' : 'report_changes_requested', {
    version: r.version,
    note,
    open_flags: blocking.length,
  });
  revalidatePath(`${ePath(e.id, 'report')}/${r.id}`);
}

export async function sendReport(form: FormData) {
  const { account, role, e, r } = await reportOn(form);
  if (r.status !== 'approved' || !canReview(role)) redirect(`${ePath(e.id, 'report')}/${r.id}?error=send`);
  const link = `${portalUrl(e.id)}/report/${r.id}`;
  const message = str(form.get('message'), 4000);
  const sent = await emailClientContacts(
    e.client_id,
    `Your ${e.title} report is ready`,
    (n) => `Hi ${n},\n\nYour ${e.title} report is ready.\n\n${message ? `${message}\n\n` : ''}View and download it in the Emruz client portal:\n${link}\n\nSign in with this email address. We look forward to walking you through it.\n\n${account.name || 'Emruz'}`,
  );
  if (!sent.length) redirect(`${ePath(e.id, 'report')}/${r.id}?error=contacts`);
  await db()`update reports set status = 'sent', sent_at = now(), sent_to = ${sent} where id = ${r.id}`;
  await db()`update engagements set status = 'delivered' where id = ${e.id} and status <> 'closed'`;
  await logActivity(e.id, account.email, 'report_sent', { version: r.version, to: sent });
  revalidatePath(`${ePath(e.id, 'report')}/${r.id}`);
}

/* ---------- Staff ---------- */

async function adminOnly() {
  const ctx = await staff();
  if (ctx.role !== 'admin') throw new Error('Admins only');
  requireRecentSignIn(ctx.account, '/workbench/staff');
  return ctx;
}

export async function addStaff(form: FormData) {
  const { account } = await adminOnly();
  const email = str(form.get('email'), 254).toLowerCase();
  const name = str(form.get('name'), 120);
  const r = str(form.get('role'), 20) === 'lead' ? 'lead' : 'assessor';
  if (!EMAIL_RE.test(email)) redirect('/workbench/staff?error=email');
  const id = await accountForEmail(email, name || null);
  // One role per person: partner staff can't also be Emruz staff
  const [partnerMember] = await db()`select 1 from partner_staff where account_id = ${id}`;
  if (partnerMember) redirect('/workbench/staff?error=partner');
  if (name) await db()`update accounts set name = ${name} where id = ${id}`;
  const makeAdmin = form.get('admin') === 'on';
  await db()`
    insert into staff (account_id, role, title, phone, is_admin, added_by) values (${id}, ${r}, ${str(form.get('title'), 120) || null}, ${str(form.get('phone'), 40) || null}, ${makeAdmin}, ${account.email})
    on conflict (account_id) do update set role = excluded.role, title = coalesce(excluded.title, staff.title),
      phone = coalesce(excluded.phone, staff.phone), is_admin = staff.is_admin or excluded.is_admin, active = true, updated_at = now()`;
  if (makeAdmin) await adminChanged(account.email, email, true);
  if (form.get('invite') === 'on') {
    await sendEmail(
      email,
      'You have access to the Emruz Workbench',
      `Hello${name ? ` ${name.split(' ')[0]}` : ''},\n\n${account.name || account.email} has given you access to the Emruz Workbench as ${r === 'lead' ? 'a lead' : 'an assessor'}.\n\nSign in with this email address: ${SITE_URL}/signin?method=email&next=/workbench\n\nEmruz`,
    ).catch((e) => console.error('staff invite failed', e));
  }
  revalidatePath('/workbench/staff');
  redirect('/workbench/staff?added=1');
}

/** Admin grants and removals are logged and alert the site admins. */
async function adminChanged(by: string, who: string, granted: boolean) {
  await logEvent(granted ? 'admin_granted' : 'admin_revoked', { by, who });
  await securityEvent('admin_changed', { by, who, granted });
}

export async function updateStaff(form: FormData) {
  const { account } = await adminOnly();
  const id = form.get('account_id');
  if (!isUuid(id)) throw new Error('Not found');
  const name = str(form.get('name'), 120);
  const r = str(form.get('role'), 20) === 'lead' ? 'lead' : 'assessor';
  // You cannot remove your own admin rights
  if (id !== account.id) {
    const makeAdmin = form.get('admin') === 'on';
    const [prev] = await db()<{ is_admin: boolean; email: string }[]>`
      select s.is_admin, a.email from staff s join accounts a on a.id = s.account_id where s.account_id = ${id}`;
    if (prev && prev.is_admin !== makeAdmin) {
      await db()`update staff set is_admin = ${makeAdmin} where account_id = ${id}`;
      await adminChanged(account.email, prev.email, makeAdmin);
    }
  }
  await db()`update accounts set name = ${name || null} where id = ${id}`;
  await db()`
    update staff set role = ${r}, title = ${str(form.get('title'), 120) || null}, credentials = ${str(form.get('credentials'), 200) || null},
      phone = ${str(form.get('phone'), 40) || null},
      notes = ${str(form.get('notes'), 2000) || null}, updated_at = now()
    where account_id = ${id}`;
  revalidatePath('/workbench/staff');
  revalidatePath(`/workbench/staff/${id}`);
  redirect('/workbench/staff?saved=1');
}

/** Deactivate keeps the person on record (and their history) but removes workbench access. */
export async function setStaffActive(form: FormData) {
  const { account } = await adminOnly();
  const id = form.get('account_id');
  if (!isUuid(id) || id === account.id) throw new Error('Not allowed');
  const active = form.get('active') === 'true';
  await db()`update staff set active = ${active}, updated_at = now() where account_id = ${id}`;
  revalidatePath('/workbench/staff');
  revalidatePath(`/workbench/staff/${id}`);
}

export async function removeStaff(form: FormData) {
  const { account } = await adminOnly();
  const id = form.get('account_id');
  if (isUuid(id) && id !== account.id) {
    const [gone] = await db()<{ is_admin: boolean; email: string }[]>`
      delete from staff s using accounts a where s.account_id = ${id} and a.id = s.account_id returning s.is_admin, a.email`;
    if (gone?.is_admin) await adminChanged(account.email, gone.email, false);
  }
  revalidatePath('/workbench/staff');
  redirect('/workbench/staff');
}

/* ---------- Deletion (30-day recovery window) ---------- */

/** Mark a self-assessment for deletion: admins, or the analyst it is assigned to. */
export async function markSelfDeleted(form: FormData) {
  const { account, role, a } = await selfOn(form.get('id'));
  if (role !== 'admin' && a.assigned_to !== account.id) throw new Error('Not authorized');
  await db()`update assessments set deleted_at = now(), deleted_by = ${account.email} where id = ${a.id} and deleted_at is null`;
  // Stay on the current view; the record just drops out of it
  revalidatePath('/workbench/self');
  revalidatePath(`/workbench/self/${a.id}`);
}

export async function restoreSelf(form: FormData) {
  const { account, role, a } = await selfOn(form.get('id'));
  if (role !== 'admin' && a.assigned_to !== account.id) throw new Error('Not authorized');
  await db()`update assessments set deleted_at = null, deleted_by = null where id = ${a.id}`;
  revalidatePath('/workbench/self');
  revalidatePath(`/workbench/self/${a.id}`);
}

/** Mark an engagement for deletion: admins, or its lead assessor. */
export async function markEngagementDeleted(form: FormData) {
  const { account, role, e } = await staffOn(form.get('id'));
  if (role !== 'admin' && e.lead_account_id !== account.id) throw new Error('Not authorized');
  await db()`update engagements set deleted_at = now(), deleted_by = ${account.email} where id = ${e.id} and deleted_at is null`;
  await logActivity(e.id, account.email, 'marked_deleted');
  revalidatePath('/workbench');
  revalidatePath(ePath(e.id));
}

export async function restoreEngagement(form: FormData) {
  const { account, role, e } = await staffOn(form.get('id'));
  if (role !== 'admin' && e.lead_account_id !== account.id) throw new Error('Not authorized');
  await db()`update engagements set deleted_at = null, deleted_by = null where id = ${e.id}`;
  await logActivity(e.id, account.email, 'restored');
  revalidatePath('/workbench');
  revalidatePath(ePath(e.id));
}

/* ---------- Guided self-assessments ---------- */

/** Start a self-assessment on a customer's behalf. The assessor confirms the customer's consent. */
export async function createGuided(form: FormData) {
  const { account } = await staff();
  const email = str(form.get('email'), 254).toLowerCase();
  const fullName = str(form.get('full_name'), 120);
  const company = str(form.get('company'), 160);
  if (!EMAIL_RE.test(email) || !fullName || !company) redirect('/workbench/self/new?error=fields');
  if (form.get('consent') !== 'yes') redirect('/workbench/self/new?error=consent');
  const r = await startGuidedAssessment({
    by: account,
    partnerId: null,
    consentVersion: `guided-${CONSENT_VERSION}`,
    consentText: `${CONSENT_TEXT} (Given to ${account.email}, who recorded it on the customer's behalf.)`,
    email,
    fullName,
    company,
    jobTitle: str(form.get('job_title'), 120) || null,
    phone: str(form.get('phone'), 40) || null,
  });
  if ('error' in r) throw new Error('Not allowed');
  redirect(`/workbench/self/${r.id}/take`);
}

/** One in-progress guided assessment: Emruz staff, or staff of its partner. */
async function guidedOn(id: string) {
  const account = await currentAccount();
  if (!account) throw new Error('Not authorized');
  const role = await staffRole(account);
  const partner = role ? null : await partnerRole(account);
  if (!role && !partner) throw new Error('Not authorized');
  if (!isUuid(id)) throw new Error('Not found');
  const [a] = await db()<AssessmentRow[]>`select * from assessments where id = ${id} and deleted_at is null and framework = ${SELF_FRAMEWORK}`;
  const row = a as AssessmentRow & { performed_by?: string | null; assigned_to?: string | null };
  if (!a || a.status !== 'in_progress') throw new Error('Not found');
  if (partner) {
    if (a.partner_id !== partner.partnerId) throw new Error('Not found');
    if (!partner.admin && row.performed_by !== account.id && row.assigned_to !== account.id) throw new Error('Not found');
  } else if (!seesAll(role) && row.performed_by !== account.id && row.assigned_to !== account.id) {
    throw new Error('Not found');
  }
  return { account, role, partner, a };
}

export async function guidedSave(id: string, data: { step: unknown; profile: unknown; answers: unknown }) {
  const { a } = await guidedOn(id);
  const step = Math.min(Math.max(0, Number(data.step) || 0), functions.length + 1);
  await db()`
    update assessments set step = ${step}, profile = ${db().json(cleanProfile(data.profile) as never)},
      answers = ${db().json(cleanAnswers(data.answers) as never)}, updated_at = now()
    where id = ${a.id}`;
  return { ok: true };
}

export async function guidedFinish(id: string, data: { profile: unknown; answers: unknown }) {
  const ctx = await guidedOn(id);
  const { a } = ctx;
  const profile = cleanProfile(data.profile);
  const answers = cleanAnswers(data.answers);
  if (!isComplete(profile, answers)) return { ok: false, error: 'Some questions are not answered yet.' };
  await db()`update assessments set profile = ${db().json(profile as never)}, answers = ${db().json(answers as never)} where id = ${a.id}`;
  const [customer] = await db()<{ id: string; email: string }[]>`select id, email from accounts where id = ${a.account_id}`;
  const reg = (await getRegistration(a.account_id))!;
  await completeAssessment({ ...a, profile, answers }, customer, reg);
  redirect(ctx.partner ? `/assessments/self/report/${a.id}` : `/workbench/self/${a.id}`);
}

/* ---------- Partners (Emruz admins) ---------- */

export async function createPartner(form: FormData) {
  const { account } = await adminOnly();
  const name = str(form.get('name'), 160);
  const notify = str(form.get('notify_email'), 254).toLowerCase();
  const domains = parseDomains(str(form.get('email_domains'), 1000));
  if (!name) redirect('/workbench/partners?error=name');
  if (notify && !EMAIL_RE.test(notify)) redirect('/workbench/partners?error=email');
  if (!domains?.length) redirect('/workbench/partners?error=domains');
  const [p] = await db()<{ id: string }[]>`
    insert into partners (name, notify_email, email_domains, created_by)
    values (${name}, ${notify || null}, ${domains}, ${account.email}) returning id`;
  await logEvent('partner_created', { partner: p.id, name, by: account.email });
  redirect(`/workbench/partners/${p.id}`);
}

export async function updatePartner(form: FormData) {
  const { account } = await adminOnly();
  const id = form.get('id');
  if (!isUuid(id)) throw new Error('Not found');
  const name = str(form.get('name'), 160);
  const notify = str(form.get('notify_email'), 254).toLowerCase();
  if (!name) redirect(`/workbench/partners/${id}?error=name`);
  if (notify && !EMAIL_RE.test(notify)) redirect(`/workbench/partners/${id}?error=email`);
  const domains = parseDomains(str(form.get('email_domains'), 1000));
  if (!domains?.length) redirect(`/workbench/partners/${id}?error=domains`);
  const active = form.get('active') === 'on';
  await db()`
    update partners set name = ${name}, notify_email = ${notify || null}, email_domains = ${domains}, active = ${active}, updated_at = now()
    where id = ${id}`;
  await logEvent('partner_updated', { partner: id, active, by: account.email });
  revalidatePath(`/workbench/partners/${id}`);
  redirect(`/workbench/partners/${id}?saved=1`);
}

export async function setPartnerLogo(form: FormData) {
  await adminOnly();
  const id = form.get('id');
  if (!isUuid(id)) throw new Error('Not found');
  const file = form.get('logo');
  if (!(file instanceof File) || !file.size) redirect(`/workbench/partners/${id}?error=logo`);
  if (file.size > 1024 * 1024) redirect(`/workbench/partners/${id}?error=logo-size`);
  const data = await file.arrayBuffer();
  const type = await detectType(data);
  if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') redirect(`/workbench/partners/${id}?error=logo`);
  await putPartnerLogo(id as string, data);
  await db()`update partners set logo_version = ${Date.now()}, updated_at = now() where id = ${id}`;
  revalidatePath(`/workbench/partners/${id}`);
  redirect(`/workbench/partners/${id}?saved=1`);
}

export async function adminAddPartnerStaff(form: FormData) {
  const { account } = await adminOnly();
  const partnerId = form.get('partner_id');
  if (!isUuid(partnerId)) throw new Error('Not found');
  const email = str(form.get('email'), 254).toLowerCase();
  if (!EMAIL_RE.test(email)) redirect(`/workbench/partners/${partnerId}?error=staff-email`);
  const r = await addPartnerStaffMember({
    partnerId: partnerId as string,
    email,
    name: str(form.get('name'), 120) || null,
    admin: form.get('admin') === 'on',
    addedBy: account.email,
  });
  if (r.error) redirect(`/workbench/partners/${partnerId}?error=${r.error}`);
  const [p] = await db()<{ name: string }[]>`select name from partners where id = ${partnerId}`;
  await sendPartnerInvite(email, str(form.get('name'), 120) || null, p?.name ?? 'your organization', account.name || account.email);
  revalidatePath(`/workbench/partners/${partnerId}`);
  redirect(`/workbench/partners/${partnerId}?added=1`);
}

export async function adminSetPartnerStaff(form: FormData) {
  await adminOnly();
  const partnerId = form.get('partner_id');
  const accountId = form.get('account_id');
  if (!isUuid(partnerId) || !isUuid(accountId)) throw new Error('Not found');
  await setPartnerStaffMember(partnerId as string, accountId as string, {
    admin: form.has('set_admin') ? form.get('set_admin') === 'on' : undefined,
    active: form.has('set_active') ? form.get('set_active') === 'on' : undefined,
  });
  revalidatePath(`/workbench/partners/${partnerId}`);
  redirect(`/workbench/partners/${partnerId}?saved=1`);
}

/** Reopen a completed self-assessment so staff can change its profile or answers with the customer. */
export async function editSelf(form: FormData) {
  const { account, role } = await staff();
  const id = form.get('id');
  if (!isUuid(id)) throw new Error('Not found');
  const a = (await getAssessment(id)) as (AssessmentRow & { performed_by?: string | null; assigned_to?: string | null }) | null;
  if (!a || a.status !== 'completed') throw new Error('Not found');
  if (!seesAll(role) && a.performed_by !== account.id && a.assigned_to !== account.id) throw new Error('Not found');
  const r = await reopenForEdit(a, { replaceDraft: false });
  if (r.error) redirect(`/workbench/self/${a.id}?error=draft`);
  // Staff continue it as a guided session
  await db()`update assessments set performed_by = coalesce(performed_by, ${account.id}), assigned_to = coalesce(assigned_to, ${account.id}) where id = ${a.id}`;
  redirect(`/workbench/self/${a.id}/take`);
}

/**
 * Move a customer to a partner, or back to Emruz: their registration and all
 * their self-assessments go together, and future ones follow.
 */
export async function moveSelfToPartner(form: FormData) {
  const { account, role } = await staff();
  if (!seesAll(role)) throw new Error('Not authorized');
  const id = form.get('id');
  if (!isUuid(id)) throw new Error('Not found');
  const raw = form.get('partner_id');
  const partnerId = raw ? (isUuid(raw) ? (raw as string) : null) : null;
  if (raw && !partnerId) throw new Error('Not found');
  if (partnerId) {
    const [p] = await db()`select 1 from partners where id = ${partnerId}`;
    if (!p) throw new Error('Not found');
  }
  const [a] = await db()<{ account_id: string }[]>`select account_id from assessments where id = ${id}`;
  if (!a) throw new Error('Not found');
  await db()`update assessment_registrations set partner_id = ${partnerId} where account_id = ${a.account_id}`;
  await db()`update assessments set partner_id = ${partnerId} where account_id = ${a.account_id}`;
  await logEvent('assessment_customer_moved', { partner: partnerId ?? 'emruz', by: account.email }, { accountId: a.account_id });
  revalidatePath(`/workbench/self/${id}`);
  redirect(`/workbench/self/${id}?moved=1`);
}
