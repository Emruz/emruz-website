import { isVersion } from '@/lib/server/kb/core';
import { kbError, kbJson, kbLimited, preflightKb } from '@/lib/server/kb/api';
import { bundleEnvelope, currentVersion } from '@/lib/server/kb/store';

/**
 * A knowledge base version as a signed bundle (#98): public entries for the apps, in the
 * emruz-kb-signed/1 envelope. "current" is the version the site serves now. See docs/kb-api.md.
 */
export async function GET(req: Request, { params }: { params: Promise<{ version: string }> }) {
  const limited = await kbLimited(req, 'bundle', 30);
  if (limited) return limited;
  const { version: asked } = await params;
  const version = asked === 'current' ? await currentVersion() : asked;
  if (!version || !isVersion(version)) return kbError(404, 'not_found', 'No such knowledge base version.');
  const env = await bundleEnvelope(version);
  if (!env) return kbError(404, 'not_found', 'No such knowledge base version.');
  const etag = `"${version}-${env.signature.slice(0, 16)}"`;
  const cache = asked === 'current' ? 'public, max-age=60' : 'public, max-age=86400, immutable';
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { etag, 'cache-control': cache } });
  return kbJson(env, 200, { etag, 'cache-control': cache, 'x-kb-version': version });
}

export const OPTIONS = preflightKb;
