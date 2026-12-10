'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ipFromHeaders } from '@/lib/server/api';
import { passesBotCheck } from '@/lib/server/bot-check';
import { confirmRequest, fileRequest } from '@/lib/server/privacy';
import { parseRequest } from '@/lib/privacy/core';

export async function submitPrivacyRequest(form: FormData) {
  const r = parseRequest(Object.fromEntries(form));
  if (typeof r === 'string') redirect(`/privacy/request?error=${encodeURIComponent(r)}`);
  // Honeypot and proof of work (#150): a failure gets the same answer as a real request and sends nothing.
  // An error in the check itself gets the retry message, not the error page (#162).
  let human: boolean;
  try {
    human = await passesBotCheck(form, 'privacy');
  } catch (e) {
    console.error('privacy request bot check failed', e);
    redirect('/privacy/request?error=failed');
  }
  if (!human) redirect('/privacy/request?sent=1');
  let out: 'sent' | 'limit' | 'busy';
  try {
    out = await fileRequest(r, ipFromHeaders(await headers()));
  } catch (e) {
    console.error('privacy request failed', e);
    redirect('/privacy/request?error=failed');
  }
  redirect(out === 'sent' ? '/privacy/request?sent=1' : `/privacy/request?error=${out}`);
}

export async function confirmPrivacyRequest(form: FormData) {
  const done = await confirmRequest(String(form.get('token') || ''));
  redirect(done ? `/privacy/request/confirm?done=${done.due.toISOString().slice(0, 10)}` : '/privacy/request/confirm?error=1');
}
