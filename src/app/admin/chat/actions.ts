'use server';

import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createOrg, setOrgActive, SITE_KEY } from '@/modules/chat';
import { currentAccount, isAdmin, requireRecentSignIn } from '@/lib/server/session';

// Chat operator actions (#105): Emruz admins only, with a recent sign-in.

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? '').slice(0, max);
const go = (path: string, msg: string, err = false): never => redirect(`${path}?${err ? 'err=1&' : ''}msg=${encodeURIComponent(msg)}`);

async function operator(back: string) {
  const a = await currentAccount();
  if (!a || !isAdmin(a) || a.impersonatedBy) notFound();
  requireRecentSignIn(a, back);
  return { id: a.id, email: a.email };
}

export async function setOrgActiveAction(form: FormData) {
  const org = str(form, 'org', 40);
  if (!SITE_KEY.test(org)) notFound();
  const back = `/admin/chat/${org}`;
  const op = await operator(back);
  const active = str(form, 'active', 5) === 'true';
  const r = await setOrgActive(op, org, active);
  if (!r.ok) go(back, r.error, true);
  revalidatePath('/admin/chat');
  go(back, active ? 'Resumed. Its chat is back on every site within a minute.' : 'Suspended. Its chat stops on every site within a minute.');
}

export async function createOrgAction(form: FormData) {
  const back = '/admin/chat';
  const op = await operator(back);
  const r = await createOrg(op, { key: str(form, 'key', 40), name: str(form, 'name', 80), owner: str(form, 'owner', 254) });
  if (!r.ok) go(back, r.error, true);
  revalidatePath(back);
  go(`/admin/chat/${r.key}`, 'Created. The first owner has an invitation by email.');
}
