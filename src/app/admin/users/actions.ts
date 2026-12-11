'use server';

import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/server/api';
import { logEvent } from '@/lib/server/db';
import { adminCancelEmailChange, adminStartEmailChange } from '@/lib/server/email-changes';
import { currentAccount, isAdmin, requireRecentSignIn, startImpersonation } from '@/lib/server/session';

export async function viewAs(form: FormData) {
  const admin = await currentAccount();
  if (!isAdmin(admin)) notFound();
  requireRecentSignIn(admin!, '/admin/users');
  const target = form.get('account');
  if (!isUuid(target) || target === admin!.id) redirect('/admin/users');
  await startImpersonation(admin!, target);
  await logEvent('switch_user_started', {}, { accountId: target, actor: `admin:${admin!.email}` });
  redirect('/motiv/account');
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function supportAdmin(accountId: unknown) {
  const admin = await currentAccount();
  if (!isAdmin(admin)) notFound();
  if (!isUuid(accountId)) redirect('/admin/users');
  requireRecentSignIn(admin!, `/admin/users/${accountId}`);
  return admin!;
}

/**
 * Lost mailbox (#157): support makes a new address the default after checking identity outside the site.
 * The note says how identity was checked; it is kept with the change and in the events log.
 */
export async function supportChangeEmail(form: FormData) {
  const accountId = form.get('account');
  const admin = await supportAdmin(accountId);
  const back = (r: string) => redirect(`/admin/users/${accountId}?email=${r}`);
  const email = String(form.get('email') || '').trim().toLowerCase().slice(0, 254);
  const note = String(form.get('note') || '').trim().slice(0, 500);
  if (!EMAIL_RE.test(email)) back('invalid');
  if (note.length < 10) back('note');
  back(await adminStartEmailChange(admin.email, accountId as string, email, note));
}

export async function supportCancelChange(form: FormData) {
  const accountId = form.get('account');
  const admin = await supportAdmin(accountId);
  const change = form.get('change');
  const ok = isUuid(change) && (await adminCancelEmailChange(admin.email, accountId as string, change));
  redirect(`/admin/users/${accountId}?email=${ok ? 'cancelled' : 'unchanged'}`);
}
