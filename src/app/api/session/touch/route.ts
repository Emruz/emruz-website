import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/server/api';
import { currentAccount } from '@/lib/server/session';

// Keeps an active page's session alive on the server (#177). SessionGuard calls this only after
// input on the page, when the server's idle limit is close; reading the session slides it.
// Cheaper than /api/me: one read and at most one update.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const headers = { 'cache-control': 'private, no-store' };
  try {
    const a = await currentAccount();
    return NextResponse.json(a ? { account: true, expiresAt: a.sessionEndsAt.toISOString() } : { account: null }, { headers });
  } catch {
    return NextResponse.json({ account: null, error: true }, { status: 503, headers });
  }
}
