import { NextResponse } from 'next/server';
import { isProductKey } from '@/lib/server/launch/core';
import { currentAccount, isAdmin } from '@/lib/server/session';
import { waitlistCsv } from '@/lib/server/waitlist';

/** Waiting list as CSV (#114), admins only. */
export async function GET(req: Request) {
  const a = await currentAccount();
  if (!a || !isAdmin(a)) return new NextResponse('Not found', { status: 404 });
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
