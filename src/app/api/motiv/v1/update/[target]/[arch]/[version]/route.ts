import { NextResponse } from 'next/server';
import { feedFor, parseCheck } from '@/lib/server/motiv-updates-core';
import { countCheck, latestUpdate } from '@/lib/server/motiv-updates';
import { siteSettings } from '@/lib/server/settings';

// Motiv update feed (#166): Tauri updater JSON when a newer release has this platform, 204 when not.
// Each valid check adds one to a daily total per version, target and arch. No IP or ID is stored.
const headers = { 'cache-control': 'no-store' };

export async function GET(_req: Request, { params }: { params: Promise<{ target: string; arch: string; version: string }> }) {
  const p = await params;
  const check = parseCheck(p.target, p.arch, p.version);
  if (typeof check === 'string') return NextResponse.json({ error: 'invalid_request', message: check }, { status: 400, headers });
  try {
    await countCheck(check);
  } catch (e) {
    console.error('motiv update check count failed', e);
  }
  try {
    const [latest, settings] = await Promise.all([latestUpdate(), siteSettings()]);
    const body = feedFor(latest.ok ? latest.release : null, check, settings.motivMinVersion);
    return body ? NextResponse.json(body, { headers }) : new Response(null, { status: 204, headers });
  } catch (e) {
    console.error('motiv update feed failed', e);
    return new Response(null, { status: 204, headers });
  }
}
