'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { passesBotCheck } from '@/lib/server/bot-check';
import { rateLimit } from '@/lib/server/db';
import { isAiTools } from '@/lib/launch-shared';
import { cleanSource } from '@/lib/server/launch/core';
import { EMAIL_RE } from '@/lib/server/newsletter';
import { confirmWaitlistUpdate, joinWaitlist, leaveWaitlist, waitlistProduct } from '@/lib/server/waitlist';

export type WaitlistState = { status: 'idle' | 'check' | 'invalid' | 'limited' | 'error' };

/** Join a product waiting list (#113, #114). Returns a status for the form instead of redirecting, so the page stays static. */
export async function joinWaitlistAction(_prev: WaitlistState, form: FormData): Promise<WaitlistState> {
  // Spam trap and bot check (#149): pretend success so bots move on
  if (!(await passesBotCheck(form, 'waitlist'))) return { status: 'check' };
  const email = String(form.get('email') || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) return { status: 'invalid' };
  if (form.get('consent') !== 'yes') return { status: 'invalid' };
  const product = await waitlistProduct(String(form.get('product') || '')).catch(() => null);
  if (!product?.active) return { status: 'invalid' };
  const h = await headers();
  const ip = h.get('x-nf-client-connection-ip') || h.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const ok = (await rateLimit(`wait:${email}`, 3, 3600)) && (await rateLimit(`wait-ip:${ip}`, 10, 3600));
  if (!ok) return { status: 'limited' };
  const tools = form.get('ai_tools');
  const beta = form.get('beta') === 'yes';
  const betaUse = String(form.get('beta_use') || '').trim().slice(0, 500) || null;
  try {
    await joinWaitlist(product, email, {
      source: cleanSource(form.get('source')),
      aiTools: isAiTools(tools) ? tools : null,
      beta,
      betaUse,
    });
  } catch (e) {
    console.error('waitlist join failed', e);
    return { status: 'error' };
  }
  return { status: 'check' };
}

/** Leave a waiting list from the leave page's button (#125, edge-8): a POST, so opening the emailed link changes nothing. */
export async function leaveWaitlistAction(form: FormData): Promise<void> {
  const id = String(form.get('id') || '');
  const sig = String(form.get('sig') || '');
  await leaveWaitlist(id, sig);
  redirect(`/waitlist/leave?id=${encodeURIComponent(id)}&sig=${encodeURIComponent(sig)}`);
}

/** Apply a member's confirmed changes (#125): only from the page's button (a POST), so a mail scanner opening the link changes nothing. */
export async function confirmWaitlistUpdateAction(form: FormData): Promise<void> {
  const r = await confirmWaitlistUpdate(String(form.get('id') || ''), String(form.get('sig') || ''), String(form.get('t') || ''));
  redirect(`/waitlist/update?result=${r.ok ? 'saved' : r.reason}`);
}
