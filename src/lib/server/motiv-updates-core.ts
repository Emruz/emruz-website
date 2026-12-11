// Motiv update feed (#166): checks, Tauri updater JSON and upgrade reports. Pure functions; tests load this file directly.
import 'server-only';

export const TARGETS = ['darwin', 'windows', 'linux'] as const;
export const ARCHES = ['aarch64', 'x86_64'] as const;
export const RESULTS = ['success', 'failure'] as const;
export const TIERS = ['free', 'pro'] as const;
/** Installer types the app sends as ?bundle= (tauri-plugin-updater 2.10 looks for {os}-{arch}-{installer} first). */
export const BUNDLES = ['app', 'nsis', 'msi', 'appimage', 'deb'] as const;
export type Bundle = (typeof BUNDLES)[number];
export type Target = (typeof TARGETS)[number];
export type Arch = (typeof ARCHES)[number];

/** Where release files may be downloaded from. The url comes from latest.json and is never built here. */
export const RELEASES_REPO = 'Emruz/motiv-releases';
const DOWNLOAD_PREFIX = `https://github.com/${RELEASES_REPO}/releases/download/`;

const VERSION = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-([0-9A-Za-z.-]{1,32}))?$/;
const MAX_NOTES = 20_000;
const MAX_SIGNATURE = 2_000;

/** A semantic version as the app sends it (a leading v is allowed and dropped). Null if invalid. */
export function cleanVersion(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = VERSION.exec(v.trim());
  if (!m) return null;
  return `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}${m[4] ? `-${m[4]}` : ''}`;
}

/** Compare two versions cleaned by cleanVersion: negative, 0 or positive. A pre-release sorts before its release. */
export function compareVersions(a: string, b: string): number {
  const pa = VERSION.exec(a)!;
  const pb = VERSION.exec(b)!;
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d) return d;
  }
  const ra = pa[4];
  const rb = pb[4];
  if (!ra || !rb) return ra === rb ? 0 : ra ? -1 : 1;
  const xa = ra.split('.');
  const xb = rb.split('.');
  for (let i = 0; i < Math.max(xa.length, xb.length); i++) {
    if (xa[i] === undefined) return -1;
    if (xb[i] === undefined) return 1;
    const na = /^\d+$/.test(xa[i]);
    const nb = /^\d+$/.test(xb[i]);
    if (na && nb) {
      const d = Number(xa[i]) - Number(xb[i]);
      if (d) return d;
    } else if (na !== nb) return na ? -1 : 1;
    else if (xa[i] !== xb[i]) return xa[i] < xb[i] ? -1 : 1;
  }
  return 0;
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

export interface CheckParams {
  target: Target;
  arch: Arch;
  version: string;
}

/** The path segments of GET /api/motiv/v1/update/{target}/{arch}/{current_version}. */
export function parseCheck(target: unknown, arch: unknown, version: unknown): CheckParams | string {
  if (!oneOf(TARGETS, target)) return 'target must be darwin, windows or linux.';
  if (!oneOf(ARCHES, arch)) return 'arch must be aarch64 or x86_64.';
  const v = cleanVersion(version);
  if (!v) return 'current_version is invalid.';
  return { target, arch, version: v };
}

export interface PlatformRelease {
  url: string;
  signature: string;
}

export interface LatestRelease {
  version: string;
  notes: string;
  pub_date: string;
  min_version: string | null;
  platforms: Record<string, PlatformRelease>;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A download url from latest.json, kept only if it points at a motiv-releases release file. */
export function safeUrl(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 500 || !v.startsWith(DOWNLOAD_PREFIX)) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' || u.host !== 'github.com' || u.search || u.hash || u.username || u.password) return null;
    if (!u.pathname.startsWith(`/${RELEASES_REPO}/releases/download/`) || u.pathname.includes('..')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * latest.json from a motiv-releases release (Tauri updater format, plus min_version). Platforms with a bad url or
 * no signature are dropped. Returns a reason string when the file can't be used.
 */
export function parseLatest(raw: unknown): LatestRelease | string {
  if (!isObject(raw)) return 'not a JSON object';
  const version = cleanVersion(raw.version);
  if (!version) return 'version is invalid';
  const notes = typeof raw.notes === 'string' ? raw.notes.slice(0, MAX_NOTES) : '';
  const pub = typeof raw.pub_date === 'string' && Number.isFinite(Date.parse(raw.pub_date)) ? raw.pub_date : '';
  if (!pub) return 'pub_date is invalid';
  let min: string | null = null;
  if (raw.min_version !== undefined && raw.min_version !== null) {
    min = cleanVersion(raw.min_version);
    if (!min) return 'min_version is invalid';
  }
  if (!isObject(raw.platforms)) return 'platforms is missing';
  const platforms: Record<string, PlatformRelease> = {};
  for (const [key, p] of Object.entries(raw.platforms)) {
    if (!/^[a-z0-9_-]{1,40}$/.test(key) || !isObject(p)) continue;
    const url = safeUrl(p.url);
    const signature = typeof p.signature === 'string' ? p.signature.trim() : '';
    if (!url || !signature || signature.length > MAX_SIGNATURE) continue;
    platforms[key] = { url, signature };
  }
  if (!Object.keys(platforms).length) return 'no usable platforms';
  return { version, notes, pub_date: pub, min_version: min, platforms };
}

/** The Tauri platform key, {target}-{arch}. */
export const platformKey = (target: Target, arch: Arch) => `${target}-${arch}`;

/** The ?bundle= value when it's a known installer type; anything else (unknown, missing, junk) is ignored. */
export function parseBundle(v: unknown): Bundle | null {
  return oneOf(BUNDLES, v) ? v : null;
}

/** The Tauri platform keys to try, most specific first: {target}-{arch}-{bundle}, then {target}-{arch}. */
export function platformKeys(target: Target, arch: Arch, bundle: Bundle | null): string[] {
  const base = platformKey(target, arch);
  return bundle ? [`${base}-${bundle}`, base] : [base];
}

/** Tauri updater dynamic response, plus min_version at the top level (the app reads it from the raw response). */
export interface FeedBody {
  version: string;
  notes: string;
  pub_date: string;
  min_version: string;
  url: string;
  signature: string;
}

/**
 * What the feed answers: the updater JSON when the latest release is newer than the app and has a platform entry
 * for {target}-{arch}-{bundle} or {target}-{arch}, or null (204). The admin minimum version, when set, overrides
 * the file's min_version.
 */
export function feedFor(latest: LatestRelease | null, check: CheckParams, adminMin: string | null, bundle: Bundle | null = null): FeedBody | null {
  if (!latest) return null;
  if (compareVersions(latest.version, check.version) <= 0) return null;
  const key = platformKeys(check.target, check.arch, bundle).find((k) => Object.hasOwn(latest.platforms, k));
  if (!key) return null;
  const p = latest.platforms[key];
  const min = cleanVersion(adminMin) ?? latest.min_version ?? '0.0.0';
  return { version: latest.version, notes: latest.notes, pub_date: latest.pub_date, min_version: min, url: p.url, signature: p.signature };
}

export interface UpgradeReport {
  from_version: string;
  to_version: string;
  target: Target;
  arch: Arch;
  result: (typeof RESULTS)[number];
  tier: (typeof TIERS)[number];
}

/** The body of POST /api/motiv/v1/update/report. Other fields are ignored and never stored. */
export function parseReport(b: Record<string, unknown>): UpgradeReport | string {
  const from = cleanVersion(b.from_version);
  if (!from) return 'from_version is invalid.';
  const to = cleanVersion(b.to_version);
  if (!to) return 'to_version is invalid.';
  if (!oneOf(TARGETS, b.target)) return 'target must be darwin, windows or linux.';
  if (!oneOf(ARCHES, b.arch)) return 'arch must be aarch64 or x86_64.';
  if (!oneOf(RESULTS, b.result)) return 'result must be success or failure.';
  if (!oneOf(TIERS, b.tier)) return 'tier must be free or pro.';
  return { from_version: from, to_version: to, target: b.target, arch: b.arch, result: b.result, tier: b.tier };
}

/** Success rate as a whole percent, or null with no reports. */
export function successRate(success: number, failure: number): number | null {
  const n = success + failure;
  return n ? Math.round((success / n) * 100) : null;
}
