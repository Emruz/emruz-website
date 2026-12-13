'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, logEvent, rateLimit } from '@/lib/server/db';
import { startEmailChange, type ChangeAction } from '@/lib/server/email-changes';
import { currentAccount, requireRecentSignIn, type Account } from '@/lib/server/session';
import { deleteAvatar, putAvatar } from '@/lib/server/avatars';
import { detectType } from '@/lib/server/filetype';
import { getProfile } from '@/lib/server/profile';
import { isUuid } from '@/lib/server/api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PHOTO = 512 * 1024;
const MAX_ADDRESSES = 10;
const field = (v: FormDataEntryValue | null, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function me() {
  const a = await currentAccount();
  if (!a) redirect('/signin?next=/profile');
  // Viewing as someone else must not change their profile
  if (a.impersonatedBy) throw new Error('Switch back to your own account to edit a profile');
  return a;
}

/** Name, phones, company and addresses, saved together from the Edit view. */
export async function saveProfile(form: FormData) {
  const a = await me();
  await db()`
    update accounts set
      name = ${field(form.get('name'), 120) || null},
      job_title = ${field(form.get('job_title'), 120) || null},
      phone_mobile = ${field(form.get('phone_mobile'), 40) || null},
      phone_work = ${field(form.get('phone_work'), 40) || null},
      company = ${field(form.get('company'), 160) || null}
    where id = ${a.id}`;

  const col = (k: string) => form.getAll(k).map((v) => field(v, 200));
  const [labels, line1, line2, city, region, postal, country] = ['addr_label', 'addr_line1', 'addr_line2', 'addr_city', 'addr_region', 'addr_postal', 'addr_country'].map(col);
  const def = Number(form.get('addr_default'));
  const rows = line1
    .map((l1, i) => ({
      account_id: a.id,
      label: labels[i] || null,
      line1: l1,
      line2: line2[i] || null,
      city: city[i] || null,
      region: region[i] || null,
      postal_code: postal[i] || null,
      country: country[i] || null,
      is_default: i === def,
      position: i,
    }))
    .filter((r) => r.line1)
    .slice(0, MAX_ADDRESSES);
  if (rows.length && !rows.some((r) => r.is_default)) rows[0].is_default = true;
  await db().begin(async (tx) => {
    await tx`delete from account_addresses where account_id = ${a.id}`;
    if (rows.length) {
      await tx`insert into account_addresses ${tx(rows, 'account_id', 'label', 'line1', 'line2', 'city', 'region', 'postal_code', 'country', 'is_default', 'position')}`;
    }
  });
  revalidatePath('/profile');
  redirect('/profile?saved=1');
}

/**
 * Email changes need approval from the current default address first (#157), and a recent sign-in to start.
 * Adding an address or making one the default then needs the new address to confirm.
 */
async function startChange(a: Account, action: ChangeAction, email: string, identityId: string | null = null) {
  if (!(await rateLimit(`email-change:${a.id}`, 5, 3600))) redirect('/profile?email=limit&edit=1');
  const r = await startEmailChange(a, action, email, identityId);
  revalidatePath('/profile');
  redirect(`/profile?email=${r === 'sent' ? 'approve' : 'failed'}&edit=1`);
}

export async function addEmailAddress(form: FormData) {
  const a = await me();
  requireRecentSignIn(a, '/profile?edit=1');
  const email = field(form.get('email'), 254).toLowerCase();
  if (!EMAIL_RE.test(email)) redirect('/profile?email=invalid&edit=1');
  const p = await getProfile(a.id);
  if (p?.emails.some((e) => e.email.toLowerCase() === email)) redirect('/profile?email=same&edit=1');
  await startChange(a, 'add', email);
}

/** Make one of the account's verified addresses the default. */
export async function makeDefaultEmail(form: FormData) {
  const a = await me();
  requireRecentSignIn(a, '/profile?edit=1');
  const email = field(form.get('email'), 254).toLowerCase();
  const p = await getProfile(a.id);
  const pick = p?.emails.find((e) => e.email.toLowerCase() === email);
  if (!pick || pick.isDefault) redirect('/profile?edit=1');
  await startChange(a, 'default', email);
}

export async function removeEmailAddress(form: FormData) {
  const a = await me();
  requireRecentSignIn(a, '/profile?edit=1');
  const id = form.get('identity');
  const p = await getProfile(a.id);
  const pick = isUuid(id) ? p?.emails.find((e) => e.removableId === id) : undefined;
  if (!pick) redirect('/profile?edit=1');
  await startChange(a, 'remove', pick.email, id as string);
}

/** The browser crops and shrinks the photo first; this checks what arrived. */
export async function uploadPhoto(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const a = await me();
  const file = form.get('photo');
  if (!(file instanceof Blob) || file.size === 0) return { ok: false, error: 'Choose a photo.' };
  if (file.size > MAX_PHOTO) return { ok: false, error: 'That photo is too large.' };
  if (!(await rateLimit(`avatar:${a.id}`, 20, 3600))) return { ok: false, error: 'Too many changes. Try again later.' };
  const data = await file.arrayBuffer();
  const type = await detectType(data);
  if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') return { ok: false, error: 'Use a JPEG, PNG or WebP image.' };
  await putAvatar(a.id, data);
  await db()`update accounts set avatar_version = ${Date.now()} where id = ${a.id}`;
  await logEvent('avatar_updated', {}, { accountId: a.id });
  revalidatePath('/profile');
  return { ok: true };
}

export async function removePhoto() {
  const a = await me();
  await deleteAvatar(a.id);
  await db()`update accounts set avatar_version = null where id = ${a.id}`;
  revalidatePath('/profile');
  redirect('/profile?edit=1');
}

