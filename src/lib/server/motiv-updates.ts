import 'server-only';
import { db, rateLimit } from './db';
import { parseLatest, RELEASES_REPO, safeUrl, type CheckParams, type LatestRelease, type UpgradeReport } from './motiv-updates-core';

// Motiv update feed (#166). latest.json is read from the latest Emruz/motiv-releases release and cached for
// 10 minutes. MOTIV_RELEASES_GITHUB_TOKEN (Contents: read-only on that repo) avoids GitHub's anonymous rate
// limit; without it the feed still works. Checks and upgrade reports are kept only as daily totals.

const LATEST = `https://api.github.com/repos/${RELEASES_REPO}/releases/latest`;
const CACHE_SECONDS = 600;
/** Checks and reports counted per hour across everyone, so a flood can't fill the tables. No IP is used or stored. */
const COUNT_CAP_PER_HOUR = 20_000;

export type LatestLookup = { ok: true; tag: string; release: LatestRelease } | { ok: false; tag: string | null; reason: string };

let lastLogged = 0;
function logOnce(reason: string) {
  if (Date.now() - lastLogged < CACHE_SECONDS * 1000) return;
  lastLogged = Date.now();
  console.warn(`motiv update feed: ${reason}`);
}

/** latest.json from the latest motiv-releases release. Never throws. */
export async function latestUpdate(f: typeof fetch = fetch): Promise<LatestLookup> {
  let tag: string | null = null;
  try {
    const token = process.env.MOTIV_RELEASES_GITHUB_TOKEN;
    const res = await f(LATEST, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'emruz.com',
        'x-github-api-version': '2022-11-28',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      next: { revalidate: CACHE_SECONDS },
      signal: AbortSignal.timeout(5000),
    } as RequestInit);
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const r = (await res.json()) as { tag_name?: string; assets?: { name: string; browser_download_url: string }[] };
    tag = typeof r.tag_name === 'string' ? r.tag_name.slice(0, 50) : null;
    const asset = r.assets?.find((a) => a.name === 'latest.json');
    if (!asset) return fail(tag, `release ${tag ?? '?'} has no latest.json`);
    // Fetched only from a motiv-releases download url, and as a public file: no token goes to the download host
    const fileUrl = safeUrl(asset.browser_download_url);
    if (!fileUrl) return fail(tag, 'latest.json has an unexpected download url');
    const file = await f(fileUrl, {
      headers: { accept: 'application/json', 'user-agent': 'emruz.com' },
      next: { revalidate: CACHE_SECONDS },
      signal: AbortSignal.timeout(5000),
    } as RequestInit);
    if (!file.ok) throw new Error(`latest.json ${file.status}`);
    const text = await file.text();
    if (text.length > 200_000) return fail(tag, 'latest.json is too large');
    const parsed = parseLatest(JSON.parse(text));
    if (typeof parsed === 'string') return fail(tag, `latest.json in ${tag ?? '?'}: ${parsed}`);
    return { ok: true, tag: tag ?? `v${parsed.version}`, release: parsed };
  } catch (e) {
    return fail(tag, `lookup failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function fail(tag: string | null, reason: string): LatestLookup {
  logOnce(reason);
  return { ok: false, tag, reason };
}

/** Add one check to today's total for this version and platform. */
export async function countCheck(c: CheckParams): Promise<void> {
  if (!(await rateLimit('motiv-update:count-hour', COUNT_CAP_PER_HOUR, 3600))) return;
  await db()`
    insert into motiv_update_checks (day, version, target, arch, count)
    values ((now() at time zone 'utc')::date, ${c.version}, ${c.target}, ${c.arch}, 1)
    on conflict (day, version, target, arch) do update set count = motiv_update_checks.count + 1`;
}

/** Add one upgrade result to today's total. */
export async function countReport(r: UpgradeReport): Promise<boolean> {
  if (!(await rateLimit('motiv-update:report-hour', COUNT_CAP_PER_HOUR, 3600))) return false;
  await db()`
    insert into motiv_upgrade_reports (day, from_version, to_version, target, arch, result, tier, count)
    values ((now() at time zone 'utc')::date, ${r.from_version}, ${r.to_version}, ${r.target}, ${r.arch}, ${r.result}, ${r.tier}, 1)
    on conflict (day, from_version, to_version, target, arch, result, tier) do update set count = motiv_upgrade_reports.count + 1`;
  return true;
}

export interface InstallRow {
  version: string;
  target: string;
  arch: string;
  today: number;
  yesterday: number;
  week: number;
}

/** Update checks by version and platform: today so far, yesterday (UTC) and the last 7 days. */
export async function installCounts(): Promise<InstallRow[]> {
  return db()<InstallRow[]>`
    select version, target, arch,
      coalesce(sum(count) filter (where day = (now() at time zone 'utc')::date), 0)::int as today,
      coalesce(sum(count) filter (where day = (now() at time zone 'utc')::date - 1), 0)::int as yesterday,
      sum(count)::int as week
    from motiv_update_checks
    where day > (now() at time zone 'utc')::date - 7
    group by version, target, arch
    order by week desc, version desc, target, arch
    limit 200`;
}

export interface UpgradeRow {
  from_version: string;
  to_version: string;
  target: string;
  arch: string;
  tier: string;
  success: number;
  failure: number;
}

/** Upgrade results over the last 30 days. */
export async function upgradeCounts(): Promise<UpgradeRow[]> {
  return db()<UpgradeRow[]>`
    select from_version, to_version, target, arch, tier,
      coalesce(sum(count) filter (where result = 'success'), 0)::int as success,
      coalesce(sum(count) filter (where result = 'failure'), 0)::int as failure
    from motiv_upgrade_reports
    where day > (now() at time zone 'utc')::date - 30
    group by from_version, to_version, target, arch, tier
    order by to_version desc, failure desc, success desc
    limit 200`;
}
