import { NextResponse } from 'next/server';
import { SITE_URL } from '@/lib/server/config';
import { clientIp, sameOrigin } from '@/lib/server/api';
import { rateLimit } from '@/lib/server/db';
import { approveEmailChange, confirmEmailChange, refuseEmailChange } from '@/lib/server/email-changes';
import { currentAccount } from '@/lib/server/session';

// /auth/email-change posts here (#157). A POST keeps email scanners that prefetch links from using them up.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const form = await req.formData();
  const op = String(form.get('op') || '');
  const token = String(form.get('token') || '').slice(0, 200);
  const to = (path: string) => NextResponse.redirect(new URL(path, SITE_URL), 303);
  const done = (result: string) => to(`/auth/email-change?result=${result}`);
  const ip = clientIp(req);
  if (!(await rateLimit(`email-change-link:${ip}`, 30, 3600))) return done('limit');
  if (!token) return done('invalid');

  if (op === 'approve') return done(await approveEmailChange(token));
  if (op === 'cancel') return done(await refuseEmailChange(token, ip));
  if (op === 'confirm') {
    const r = await confirmEmailChange(token, (await currentAccount())?.id ?? null);
    if (r === 'signin') return to(`/signin?next=${encodeURIComponent(`/auth/email-change?op=confirm&token=${token}`)}`);
    return done(r);
  }
  return done('invalid');
}
