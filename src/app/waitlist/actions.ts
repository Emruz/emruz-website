'use server';

import { headers } from 'next/headers';
import { rateLimit } from '@/lib/server/db';
import { EMAIL_RE } from '@/lib/server/newsletter';
import { isWaitlistProduct, joinWaitlist } from '@/lib/server/waitlist';

export type WaitlistState = { status: 'idle' | 'check' | 'invalid' | 'limited' | 'error' };

/** Join a product waitlist (#113). Returns a status for the form instead of redirecting, so the page stays static. */
export async function joinWaitlistAction(_prev: WaitlistState, form: FormData): Promise<WaitlistState> {
  // Spam trap: pretend success so bots move on
  if (String(form.get('website') || '')) return { status: 'check' };
  const product = String(form.get('product') || '');
  const email = String(form.get('email') || '').trim().toLowerCase();
  if (!isWaitlistProduct(product) || !EMAIL_RE.test(email) || email.length > 254) return { status: 'invalid' };
  const h = await headers();
  const ip = h.get('x-nf-client-connection-ip') || h.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const ok = (await rateLimit(`wait:${email}`, 3, 3600)) && (await rateLimit(`wait-ip:${ip}`, 10, 3600));
  if (!ok) return { status: 'limited' };
  try {
    await joinWaitlist(product, email);
  } catch (e) {
    console.error('waitlist join failed', e);
    return { status: 'error' };
  }
  return { status: 'check' };
}
