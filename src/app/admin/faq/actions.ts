'use server';

import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { AUDIENCES, parseFaqExport, parseSynonymsText } from '@/lib/server/chat/core';
import { applyImport, importPlan, markReviewed, resolveConflict, saveFaq, saveSynonyms, setFaqRetired } from '@/lib/server/chat/admin';
import { currentAccount, isAdmin, requireRecentSignIn } from '@/lib/server/session';

/** Chat bot FAQ admin (#97). Admins only, with a recent sign-in. */
async function admin(back: string) {
  const a = await currentAccount();
  if (!a) redirect(`/signin?reauth=1&next=${encodeURIComponent(back)}`);
  if (!isAdmin(a)) notFound();
  requireRecentSignIn(a, back);
  return `admin:${a.email}`;
}

const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;
const list = (v: FormDataEntryValue | null) =>
  String(v ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

export interface FaqFormValues {
  key: string;
  question: string;
  answer: string;
  audience: string[];
  source: string;
  tags: string;
  actions: string;
  featured: boolean;
  sort: string;
}

export interface FaqFormState {
  error: string | null;
  values: FaqFormValues | null;
}

export async function saveFaqForm(_prev: FaqFormState, form: FormData): Promise<FaqFormState> {
  const original = String(form.get('original') || '') || null;
  const back = original ? `/admin/faq/${original}` : '/admin/faq/new';
  const actor = await admin(back);
  const values: FaqFormValues = {
    key: String(form.get('key') || '').trim(),
    question: String(form.get('question') || ''),
    answer: String(form.get('answer') || ''),
    audience: form.getAll('audience').map(String).filter((a) => (AUDIENCES as readonly string[]).includes(a)),
    source: String(form.get('source') || '').trim(),
    tags: String(form.get('tags') || ''),
    actions: String(form.get('actions') || ''),
    featured: form.get('featured') === 'on',
    sort: String(form.get('sort') || '100').trim(),
  };
  const r = await saveFaq(
    {
      key: values.key,
      question: values.question,
      answer: values.answer,
      audience: values.audience,
      source: values.source || null,
      tags: list(values.tags),
      actions: list(values.actions),
      featured: values.featured,
      sort: /^\d{1,5}$/.test(values.sort) ? Number(values.sort) : NaN,
    },
    original,
    actor,
  );
  if (!r.ok) return { error: r.error, values };
  // From "Answer this" on the review page: that question is dealt with
  const done = String(form.get('done') || '');
  if (done) await markReviewed(done, actor, r.key);
  revalidatePath('/admin/faq');
  redirect(`/admin/faq/${r.key}?msg=${encodeURIComponent('Saved. The bot answers with this version now.')}`);
}

export async function retireFaq(form: FormData) {
  const key = String(form.get('key') || '');
  if (!KEY.test(key)) notFound();
  const actor = await admin(`/admin/faq/${key}`);
  const retire = form.get('retire') === '1';
  await setFaqRetired(key, retire, actor);
  redirect(`/admin/faq/${key}?msg=${encodeURIComponent(retire ? 'Retired. The bot no longer uses it.' : 'Restored.')}`);
}

export async function resolveFaqConflict(form: FormData) {
  const key = String(form.get('key') || '');
  if (!KEY.test(key)) notFound();
  const actor = await admin(`/admin/faq/${key}`);
  const keep = form.get('keep') === 'code' ? 'code' : 'admin';
  const ok = await resolveConflict(key, keep, actor);
  const msg = !ok ? 'Nothing to resolve.' : keep === 'code' ? 'The code version is live, and code sync looks after this FAQ again.' : 'Kept your version.';
  redirect(`/admin/faq/${key}?msg=${encodeURIComponent(msg)}${ok ? '' : '&err=1'}`);
}

export async function saveSynonymsForm(form: FormData) {
  const actor = await admin('/admin/faq/synonyms');
  const r = parseSynonymsText(String(form.get('synonyms') || ''));
  if (!r.ok) redirect(`/admin/faq/synonyms?err=1&msg=${encodeURIComponent(`Nothing saved. ${r.error}`)}`);
  await saveSynonyms(r.rows, actor);
  redirect(`/admin/faq/synonyms?msg=${encodeURIComponent(`Saved ${r.rows.length} synonym lines.`)}`);
}

export async function markQuestionDone(form: FormData) {
  const actor = await admin('/admin/faq/review');
  await markReviewed(String(form.get('norm') || ''), actor);
  redirect('/admin/faq/review?msg=Marked%20done.');
}

export interface ImportState {
  stage: 'start' | 'preview' | 'done';
  text: string;
  problems: string[];
  add: string[];
  change: string[];
  same: number;
  message: string | null;
}

/** Preview first; apply only when the previewed text is sent back with apply=1. */
export async function importFaqsForm(_prev: ImportState, form: FormData): Promise<ImportState> {
  const actor = await admin('/admin/faq/import');
  const text = String(form.get('text') || '');
  const { faqs, problems } = parseFaqExport(text);
  const empty: ImportState = { stage: 'start', text, problems, add: [], change: [], same: 0, message: null };
  if (problems.length) return empty;
  if (form.get('apply') === '1') {
    const r = await applyImport(faqs, actor);
    revalidatePath('/admin/faq');
    return { ...empty, stage: 'done', text: '', message: `Imported: ${r.added} added, ${r.changed} changed. They count as admin edits.` };
  }
  const plan = await importPlan(faqs);
  return {
    stage: 'preview',
    text,
    problems: [],
    add: plan.add.map((f) => f.key),
    change: plan.change.map((f) => f.key),
    same: plan.same.length,
    message: null,
  };
}
