import { NextResponse } from 'next/server';
import { clientIp, sameOrigin } from '@/lib/server/api';
import { SITE_URL } from '@/lib/server/config';
import { rateLimit } from '@/lib/server/db';
import { isProductKey } from '@/lib/server/launch/core';
import { startReservation } from '@/lib/server/launch/offer';
import { currentAccount } from '@/lib/server/session';

/** Reserve a founder's place (#114): redirects to Stripe Checkout in setup mode. Nothing is charged. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const product = String((await req.formData()).get('product') || '');
  const page = product === 'motiv-brain' ? '/motiv/brain' : '/';
  const back = (why: string) => NextResponse.redirect(new URL(`${page}?reserve=${why}#founder`, SITE_URL), 303);
  if (!isProductKey(product)) return back('not_open');
  if (!(await rateLimit(`reserve:ip:${clientIp(req)}`, 10, 3600))) return back('limited');
  try {
    const r = await startReservation(product, await currentAccount());
    return r.ok ? NextResponse.redirect(r.url, 303) : back(r.reason);
  } catch (e) {
    console.error('reservation start failed', e);
    return back('error');
  }
}
