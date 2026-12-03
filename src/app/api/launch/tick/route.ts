import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { runLaunchTick } from '@/lib/server/launch/offer';

/**
 * Scheduled launch work (#114), called every 15 minutes by netlify/functions/launch-tick.mts
 * with LAUNCH_TICK_SECRET. Only does what is due, so an extra call is harmless.
 */
export async function POST(req: Request) {
  const secret = process.env.LAUNCH_TICK_SECRET;
  if (!secret) return new NextResponse('Not configured', { status: 500 });
  const got = Buffer.from(req.headers.get('authorization') || '');
  const want = Buffer.from(`Bearer ${secret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return new NextResponse('Forbidden', { status: 403 });
  try {
    return NextResponse.json(await runLaunchTick());
  } catch (e) {
    console.error('launch tick failed', e);
    return new NextResponse('Failed', { status: 500 });
  }
}
