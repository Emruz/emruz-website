import { NextResponse } from 'next/server';
import { clientIp } from '@/lib/server/api';
import { rateLimit } from '@/lib/server/db';
import { newChallenge } from '@/lib/server/bot-check';

/** A fresh bot-check challenge for a public form (#149). */
export async function GET(req: Request) {
  const headers = { 'cache-control': 'no-store' };
  if (!(await rateLimit(`bot-check-ip:${clientIp(req)}`, 120, 3600))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers });
  }
  return NextResponse.json(newChallenge(), { headers });
}
