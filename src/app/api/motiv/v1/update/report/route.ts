import { NextResponse } from 'next/server';
import { parseReport } from '@/lib/server/motiv-updates-core';
import { countReport } from '@/lib/server/motiv-updates';

// Motiv upgrade results (#166): from and to version, platform, result and tier, kept only as daily totals.
// No per-IP limit, so no IP is stored; a global hourly cap stops a flood.
const headers = { 'cache-control': 'no-store' };
const reply = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers });

export async function POST(req: Request) {
  if (Number(req.headers.get('content-length') ?? 0) > 2000) return reply(400, { error: 'invalid_request', message: 'Body is too large.' });
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 2000) return reply(400, { error: 'invalid_request', message: 'Body is too large.' });
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: 'invalid_request', message: 'Expected a JSON body.' });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { error: 'invalid_request', message: 'Expected a JSON body.' });
  const report = parseReport(body as Record<string, unknown>);
  if (typeof report === 'string') return reply(400, { error: 'invalid_request', message: report });
  try {
    if (!(await countReport(report))) return reply(429, { error: 'rate_limited' });
    return reply(200, { ok: true });
  } catch (e) {
    console.error('motiv upgrade report failed', e);
    return reply(500, { error: 'server_error' });
  }
}
