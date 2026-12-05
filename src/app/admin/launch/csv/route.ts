import { NextResponse } from 'next/server';
import { isProductKey } from '@/lib/server/launch/core';
import { currentAccount, isAdmin, needsStepUp } from '@/lib/server/session';
import { waitlistCsv } from '@/lib/server/waitlist';

/** Waiting list as CSV (#114), admins only. */
export async function GET(req: Request) {
  const a = await currentAccount();
  if (!a || !isAdmin(a)) return new NextResponse('Not found', { status: 404 });
  // Personal data export: same recent sign-in as admin changes
  if (needsStepUp(a)) return NextResponse.redirect(new URL('/signin?reauth=1&next=%2Fadmin%2Flaunch', req.url), 303);
  const product = new URL(req.url).searchParams.get('product') || '';
  if (!isProductKey(product)) return new NextResponse('Not found', { status: 404 });
  const csv = await waitlistCsv(product);
  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${product}-waiting-list-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
