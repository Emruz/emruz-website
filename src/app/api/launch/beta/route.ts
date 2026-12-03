import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/server/api';
import { rateLimit } from '@/lib/server/db';
import { SITE_URL } from '@/lib/server/config';
import { startBetaPurchase } from '@/lib/server/launch/beta';
import { isProductKey } from '@/lib/server/launch/core';
import { currentAccount } from '@/lib/server/session';

/** A beta tester buys the lifetime licence at the beta price (#114). Signed in, tester only. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const product = String((await req.formData()).get('product') || '');
  if (!isProductKey(product)) return new NextResponse('Not found', { status: 404 });
  const account = await currentAccount();
  const page = `/reserve/beta?product=${product}`;
  if (!account) return NextResponse.redirect(new URL(`/signin?next=${encodeURIComponent(page)}`, SITE_URL), 303);
  if (!(await rateLimit(`beta-buy:${account.id}`, 10, 3600))) return NextResponse.redirect(new URL(`${page}&err=error`, SITE_URL), 303);
  try {
    const r = await startBetaPurchase(product, account);
    return NextResponse.redirect(r.ok ? r.url : new URL(`${page}&err=${r.reason}`, SITE_URL), 303);
  } catch (e) {
    console.error('beta purchase start failed', e);
    return NextResponse.redirect(new URL(`${page}&err=error`, SITE_URL), 303);
  }
}
