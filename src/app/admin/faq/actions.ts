'use server';

import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { AUDIENCES, PRODUCTS, parseFaqExport, parseSynonymsText, planImport, importEntries, markReviewed, removeEntry, saveEntry, saveSynonymsFile, type Author, ask, type ChatAnswer, DRAFT, toFaq, currentVersion, entriesOf, publish, refreshDraft, syncReleases } from '@/modules/chat';
import { currentAccount, isAdmin, requireRecentSignIn } from '@/lib/server/session';

/** Knowledge base admin (#97, #98). Admins only, with a recent sign-in. Edits commit to emruz-kb drafts. */
async function admin(back: string): Promise<{ actor: string; author: Author }> {
  const a = await currentAccount();
  if (!a) redirect(`/signin?reauth=1&next=${encodeURIComponent(back)}`);
  if (!isAdmin(a)) notFound();
  requireRecentSignIn(a, back);
  return { actor: `admin:${a.email}`, author: { name: a.name || a.email, email: a.email } };
}

const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;
const list = (v: FormDataEntryValue | null) =>
  String(v ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
const failure = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again, and check the Netlify function log if it keeps failing.').slice(0, 300);

export interface FaqFormValues {
  key: string;
  question: string;
  /** Other ways to ask it, one per line (#100). */
  also: string;
  answer: string;
  audience: string[];
  products: string[];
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
  const { actor, author } = await admin(original ? `/admin/faq/${original}` : '/admin/faq/new');
  const values: FaqFormValues = {
    key: String(form.get('key') || '').trim(),
    question: String(form.get('question') || ''),
    also: String(form.get('also') || ''),
    answer: String(form.get('answer') || ''),
    audience: form.getAll('audience').map(String).filter((a) => (AUDIENCES as readonly string[]).includes(a)),
    products: form.getAll('products').map(String).filter((p) => (PRODUCTS as readonly string[]).includes(p)),
    source: String(form.get('source') || '').trim(),
    tags: String(form.get('tags') || ''),
    actions: String(form.get('actions') || ''),
    featured: form.get('featured') === 'on',
    sort: String(form.get('sort') || '100').trim(),
  };
  let r;
  try {
    r = await saveEntry(
      {
        key: values.key,
        question: values.question,
        also: values.also.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
        answer: values.answer,
        audience: values.audience,
        products: values.products,
        source: values.source || null,
        tags: list(values.tags),
        actions: list(values.actions),
        featured: values.featured,
        sort: /^\d{1,5}$/.test(values.sort) ? Number(values.sort) : NaN,
      },
      original,
      author,
    );
  } catch (e) {
    return { error: `Not saved: ${failure(e)}`, values };
  }
  if (!r.ok) return { error: r.error, values };
  // From "Answer this" on the review page: that question is dealt with
  const done = String(form.get('done') || '');
  if (done) await markReviewed(done, actor, r.key);
  revalidatePath('/admin/faq');
  redirect(`/admin/faq/${r.key}?msg=${encodeURIComponent(r.changed ? 'Saved to the draft. Publish a version to make it live.' : 'No change.')}`);
}

export async function removeFaq(form: FormData) {
  const key = String(form.get('key') || '');
  if (!KEY.test(key)) notFound();
  const { author } = await admin(`/admin/faq/${key}`);
  let msg = 'Removed from the draft. It stays live until you publish.';
  try {
    if (!(await removeEntry(key, author))) msg = 'It isn’t in the draft.';
  } catch (e) {
    redirect(`/admin/faq/${key}?err=1&msg=${encodeURIComponent(failure(e))}`);
  }
  redirect(`/admin/faq?msg=${encodeURIComponent(msg)}`);
}

export type PublishState = { ok: boolean; msg: string } | null;

/**
 * Publish the draft as a version. Returns the result to the button (#99): the page refreshes in
 * place and the message shows next to the button, instead of depending on a redirect.
 */
export async function publishVersion(): Promise<PublishState> {
  const { actor } = await admin('/admin/faq');
  try {
    const r = await publish(actor);
    revalidatePath('/admin/faq');
    return {
      ok: true,
      msg: `Published ${r.version}: ${r.entries} entries. The chat answers from it now and the apps get it on their next sync.${r.problems.length ? ` ${r.problems.length} file(s) were skipped; see Versions.` : ''}`,
    };
  } catch (e) {
    return { ok: false, msg: `Not published: ${failure(e)}` };
  }
}

export async function refreshKb() {
  await admin('/admin/faq');
  let msg: string;
  try {
    const added = await syncReleases(true);
    await refreshDraft();
    msg = added.length ? `Read ${added.join(', ')} from emruz-kb.` : 'Up to date with emruz-kb.';
  } catch (e) {
    redirect(`/admin/faq?err=1&msg=${encodeURIComponent(failure(e))}`);
  }
  redirect(`/admin/faq?msg=${encodeURIComponent(msg)}`);
}

export async function saveSynonymsForm(form: FormData) {
  const { author } = await admin('/admin/faq/synonyms');
  const r = parseSynonymsText(String(form.get('synonyms') || ''));
  if (!r.ok) redirect(`/admin/faq/synonyms?err=1&msg=${encodeURIComponent(`Nothing saved. ${r.error}`)}`);
  try {
    await saveSynonymsFile(r.rows, author);
  } catch (e) {
    redirect(`/admin/faq/synonyms?err=1&msg=${encodeURIComponent(failure(e))}`);
  }
  redirect(`/admin/faq/synonyms?msg=${encodeURIComponent(`Saved ${r.rows.length} lines to the draft.`)}`);
}

export async function markQuestionDone(form: FormData) {
  const { actor } = await admin('/admin/faq/review');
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

/** Preview against the draft first; apply only when the previewed text is sent back with apply=1. */
export async function importFaqsForm(_prev: ImportState, form: FormData): Promise<ImportState> {
  const { author } = await admin('/admin/faq/import');
  const text = String(form.get('text') || '');
  const { faqs, problems } = parseFaqExport(text);
  const empty: ImportState = { stage: 'start', text, problems, add: [], change: [], same: 0, message: null };
  if (problems.length) return empty;
  try {
    if (form.get('apply') === '1') {
      const changed = await importEntries(faqs, author);
      revalidatePath('/admin/faq');
      return { ...empty, stage: 'done', text: '', message: `Saved ${changed.length} entries to the draft. Publish a version to make them live.` };
    }
    await refreshDraft();
    const plan = planImport(faqs, new Map((await entriesOf(DRAFT)).map((e) => [e.key, toFaq(e)])));
    return { stage: 'preview', text, problems: [], add: plan.add.map((f) => f.key), change: plan.change.map((f) => f.key), same: plan.same.length, message: null };
  } catch (e) {
    return { ...empty, problems: [failure(e)] };
  }
}

export interface TryState {
  q: string;
  live: { version: string | null; answer: ChatAnswer } | null;
  draft: { answer: ChatAnswer } | null;
}

/** Ask the live version and the draft the same question, as an admin sees them. */
export async function tryQuestion(_prev: TryState, form: FormData): Promise<TryState> {
  await admin('/admin/faq');
  const q = String(form.get('q') || '').trim().slice(0, 300);
  if (!q) return { q, live: null, draft: null };
  const audiences = ['public', 'customer', 'partner', 'staff', 'admin'] as const;
  const current = await currentVersion();
  const [live, draft] = await Promise.all([
    ask(q, { audiences: [...audiences], signedIn: true, version: current }),
    ask(q, { audiences: [...audiences], signedIn: true, version: DRAFT }),
  ]);
  return { q, live: { version: current, answer: live.answer }, draft: { answer: draft.answer } };
}
