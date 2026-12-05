'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  acceptInvite,
  addWording,
  holdOrgKb,
  inviteMember,
  markOrgReviewed,
  publishOrgKb,
  removeMember,
  removeOrgEntry,
  revokeInvite,
  saveOrgEntry,
  saveOrgSynonyms,
  setMemberRole,
  tryOrgKb,
  type ChatReply,
  type OrgRole,
} from '@/modules/chat';
import { requireAccount, requireRecentSignIn } from '@/lib/server/session';
import { kbPath, member, memberKb, orgPath } from './member';

// Customer admin actions (#102). Each one checks membership (and owner for people) and a recent sign-in.

const str = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? '').slice(0, max);
const list = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
const failure = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again, and check the Netlify function log if it keeps failing.').slice(0, 300);
const go = (path: string, msg: string, err = false): never => redirect(`${path}?${err ? 'err=1&' : ''}msg=${encodeURIComponent(msg)}`);

// ---------- Entries ----------

export interface EntryValues {
  key: string;
  question: string;
  also: string;
  answer: string;
  source: string;
  tags: string;
  featured: boolean;
  sort: string;
}
export interface EntryState {
  error: string | null;
  values: EntryValues | null;
}

export async function saveEntryForm(_prev: EntryState, form: FormData): Promise<EntryState> {
  const org = str(form, 'org', 40);
  const kbKey = str(form, 'kb', 40);
  const original = str(form, 'original', 80) || null;
  const back = kbPath(org, kbKey, original ? `/entry/${original}` : '/new');
  const { ctx, kb } = await memberKb(org, kbKey, back, { write: true });
  const values: EntryValues = {
    key: original ?? str(form, 'key', 80).trim(),
    question: str(form, 'question', 400),
    also: str(form, 'also', 4000),
    answer: str(form, 'answer', 2000),
    source: str(form, 'source', 300).trim(),
    tags: str(form, 'tags', 1000),
    featured: form.get('featured') === 'on',
    sort: str(form, 'sort', 10).trim() || '100',
  };
  let r;
  try {
    r = await saveOrgEntry(
      ctx,
      kb,
      {
        key: values.key,
        question: values.question,
        also: values.also.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
        answer: values.answer,
        source: values.source || null,
        tags: list(values.tags),
        featured: values.featured,
        sort: /^\d{1,5}$/.test(values.sort) ? Number(values.sort) : NaN,
      },
      !original,
    );
  } catch (e) {
    return { error: `Not saved: ${failure(e)}`, values };
  }
  if (!r.ok) return { error: r.error, values };
  // From "Answer this" on the review page: that question is dealt with
  const norm = str(form, 'review', 300);
  if (norm) await markOrgReviewed(ctx, norm, { kb: kb.id, key: values.key });
  revalidatePath(kbPath(org, kbKey));
  return go(kbPath(org, kbKey, `/entry/${values.key}`), 'Saved to the draft. Publish to make it live.');
}

export async function removeEntryAction(form: FormData) {
  const org = str(form, 'org', 40);
  const kbKey = str(form, 'kb', 40);
  const key = str(form, 'key', 80);
  const { ctx, kb } = await memberKb(org, kbKey, kbPath(org, kbKey, `/entry/${key}`), { write: true });
  const ok = await removeOrgEntry(ctx, kb, key);
  revalidatePath(kbPath(org, kbKey));
  go(kbPath(org, kbKey), ok ? `Removed ${key} from the draft. Publish to make it live.` : 'No such entry.', !ok);
}

export async function saveSynonymsAction(form: FormData) {
  const org = str(form, 'org', 40);
  const kbKey = str(form, 'kb', 40);
  const back = kbPath(org, kbKey, '/synonyms');
  const { ctx, kb } = await memberKb(org, kbKey, back, { write: true });
  const r = await saveOrgSynonyms(ctx, kb, str(form, 'synonyms', 50_000));
  go(back, r.ok ? 'Synonyms saved to the draft. Publish to make them live.' : r.error, !r.ok);
}

export async function publishAction(form: FormData) {
  const org = str(form, 'org', 40);
  const kbKey = str(form, 'kb', 40);
  const back = kbPath(org, kbKey);
  const { ctx, kb } = await memberKb(org, kbKey, back, { write: true });
  let msg: string;
  let err = false;
  try {
    const r = await publishOrgKb(ctx, kb);
    msg = `Published ${r.version}: ${r.entries} entries. The chat answers from it within a minute.`;
  } catch (e) {
    msg = `Not published: ${failure(e)}`;
    err = true;
  }
  revalidatePath(back);
  go(back, msg, err);
}

export async function holdAction(form: FormData) {
  const org = str(form, 'org', 40);
  const kbKey = str(form, 'kb', 40);
  const back = kbPath(org, kbKey, '/versions');
  const { ctx, kb } = await memberKb(org, kbKey, back, { write: true });
  const version = str(form, 'version', 10) || null;
  try {
    await holdOrgKb(ctx, kb, version);
  } catch (e) {
    go(back, failure(e), true);
  }
  go(back, version ? `The chat answers from ${version} within a minute.` : 'The chat answers from the newest version again within a minute.');
}

export interface TryState {
  q: string;
  live: ChatReply | null;
  draft: ChatReply | null;
}

export async function tryAction(_prev: TryState, form: FormData): Promise<TryState> {
  const org = str(form, 'org', 40);
  const kbKey = str(form, 'kb', 40);
  const q = str(form, 'q', 300).trim();
  const { ctx, kb } = await memberKb(org, kbKey, kbPath(org, kbKey));
  if (!q) return { q, live: null, draft: null };
  const r = await tryOrgKb(ctx, kb, q);
  return { q, ...r };
}

// ---------- Review ----------

export async function addWordingAction(form: FormData) {
  const org = str(form, 'org', 40);
  const back = orgPath(org, '/review');
  const target = str(form, 'target', 130); // "<kb>/<entry>"
  const [kbKey, key] = target.split('/');
  if (!kbKey || !key) go(back, 'Choose an entry to add the wording to.', true);
  const { ctx, kb } = await memberKb(org, kbKey, back, { write: true });
  const r = await addWording(ctx, kb, key, str(form, 'question', 300), str(form, 'norm', 300));
  go(back, r.ok ? `Added to ${key} in the ${kb.name} draft. Publish to make it live.` : r.error, !r.ok);
}

export async function markDoneAction(form: FormData) {
  const org = str(form, 'org', 40);
  const back = orgPath(org, '/review');
  const { ctx } = await member(org, back, { write: true });
  await markOrgReviewed(ctx, str(form, 'norm', 300));
  go(back, 'Marked as done.');
}

// ---------- People ----------

export async function inviteAction(form: FormData) {
  const org = str(form, 'org', 40);
  const back = orgPath(org, '/people');
  const { ctx } = await member(org, back, { write: true, owner: true });
  let r;
  try {
    r = await inviteMember(ctx, str(form, 'email', 254), str(form, 'role', 10) as OrgRole);
  } catch (e) {
    r = { ok: false as const, error: failure(e) };
  }
  go(back, r.ok ? 'Invitation sent.' : r.error, !r.ok);
}

export async function revokeInviteAction(form: FormData) {
  const org = str(form, 'org', 40);
  const back = orgPath(org, '/people');
  const { ctx } = await member(org, back, { write: true, owner: true });
  await revokeInvite(ctx, str(form, 'id', 40));
  go(back, 'Invitation withdrawn.');
}

export async function memberRoleAction(form: FormData) {
  const org = str(form, 'org', 40);
  const back = orgPath(org, '/people');
  const { ctx } = await member(org, back, { write: true, owner: true });
  const r = await setMemberRole(ctx, str(form, 'account', 40), str(form, 'role', 10) as OrgRole);
  go(back, r.ok ? 'Role changed.' : r.error, !r.ok);
}

export async function removeMemberAction(form: FormData) {
  const org = str(form, 'org', 40);
  const back = orgPath(org, '/people');
  const { ctx } = await member(org, back, { write: true, owner: true });
  const r = await removeMember(ctx, str(form, 'account', 40));
  go(back, r.ok ? 'Removed.' : r.error, !r.ok);
}

export async function acceptInviteAction(form: FormData) {
  const token = str(form, 'token', 100);
  const back = `/chat-admin/invite/${token}`;
  const a = await requireAccount(back);
  requireRecentSignIn(a, back);
  if (a.impersonatedBy) go(back, 'Stop viewing the site as someone to accept an invitation.', true);
  // Only addresses a provider or an email link verified count
  const r = await acceptInvite(token, { id: a.id, emails: a.verifiedEmails });
  if (!r.ok) go(back, r.error, true);
  else redirect(orgPath(r.org));
}
