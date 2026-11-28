import { isVersion } from '@/lib/server/kb/core';
import { kbError, kbJson, kbLimited, preflightKb } from '@/lib/server/kb/api';
import { changesEnvelope, currentVersion } from '@/lib/server/kb/store';

// What changed from ?since=<version> to ?to=<version> (default: the current one), signed (#98).
export async function GET(req: Request) {
  const limited = await kbLimited(req, 'changes', 30);
  if (limited) return limited;
  const u = new URL(req.url);
  const since = u.searchParams.get('since');
  const to = u.searchParams.get('to') ?? (await currentVersion());
  if (!isVersion(since) || !to || !isVersion(to)) return kbError(400, 'invalid_request', 'Give since (and optionally to) as knowledge base versions.');
  if (since === to) return kbJson({ unchanged: true, version: to }, 200, { 'cache-control': 'public, max-age=60' });
  const env = await changesEnvelope(since, to);
  if (!env) return kbError(404, 'not_found', 'One of those versions is not known here. Fetch the full bundle instead.');
  return kbJson(env, 200, { 'cache-control': 'public, max-age=300' });
}

export const OPTIONS = preflightKb;
