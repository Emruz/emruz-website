'use server';

import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/server/api';
import { db } from '@/lib/server/db';
import { currentAccount, isAdmin, requireRecentSignIn } from '@/lib/server/session';

/** Mark an Ask Emruz question answered or closed (#98). */
export async function setAskStatus(form: FormData) {
  const a = await currentAccount();
  if (!a) redirect('/signin?reauth=1&next=%2Fadmin%2Fask');
  if (!isAdmin(a)) notFound();
  requireRecentSignIn(a, '/admin/ask');
  const id = String(form.get('id') || '');
  const status = form.get('status') === 'closed' ? 'closed' : form.get('status') === 'new' ? 'new' : 'answered';
  if (!isUuid(id)) notFound();
  await db()`update ask_emruz set status = ${status}, handled_at = ${status === 'new' ? null : new Date()}, handled_by = ${status === 'new' ? null : `admin:${a.email}`}
    where id = ${id}`;
  redirect('/admin/ask?msg=Updated.');
}
