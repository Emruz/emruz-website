import { kbJson, kbLimited, preflightKb } from '@/lib/server/kb/api';
import { currentVersion, listVersions } from '@/lib/server/kb/store';

// Knowledge base versions (#98), newest first, and the one the site serves now.
export async function GET(req: Request) {
  const limited = await kbLimited(req, 'versions');
  if (limited) return limited;
  const [versions, current] = await Promise.all([listVersions(), currentVersion()]);
  return kbJson(
    {
      current,
      versions: versions.map((v) => ({
        version: v.version,
        published_at: v.published_at,
        commit: v.commit_sha,
        sha256: v.sha256,
        kid: v.kid,
      })),
    },
    200,
    { 'cache-control': 'public, max-age=60' },
  );
}

export const OPTIONS = preflightKb;
