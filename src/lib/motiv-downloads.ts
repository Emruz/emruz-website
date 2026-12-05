// Picks the right Motiv installer for each platform from a GitHub release.
// Pure functions so they can be tested without the network (tests/downloads.test.mts).

export type Platform = 'mac' | 'windows' | 'linux';

export interface ReleaseAsset {
  name: string;
  url: string;
  size: number;
}

export interface Download {
  platform: Platform;
  label: string;
  kind: string;
  name: string;
  url: string;
  size: number;
  /** Mac only: which chip the build runs on */
  arch?: MacArch;
}

export type MacArch = 'apple-silicon' | 'intel' | 'universal';

export const MAC_ARCH_LABEL: Record<MacArch, string> = {
  'apple-silicon': 'Apple Silicon',
  intel: 'Intel',
  universal: 'Apple Silicon and Intel',
};

export interface MotivRelease {
  version: string;
  /** The recommended installer for each platform */
  primary: Partial<Record<Platform, Download>>;
  /** Every installer, recommended ones included */
  all: Download[];
  /** Mac installers, Apple Silicon first. The browser can't tell Intel from Apple Silicon, so the page offers each one. */
  mac: Download[];
}

export const PLATFORM_LABEL: Record<Platform, string> = {
  mac: 'Mac',
  windows: 'Windows',
  linux: 'Linux',
};

// Order sets which file is recommended when a platform has more than one
const KINDS: { test: RegExp; platform: Platform; kind: string }[] = [
  { test: /\.dmg$/i, platform: 'mac', kind: 'Mac installer' },
  { test: /-setup\.exe$/i, platform: 'windows', kind: 'Windows installer' },
  { test: /\.msi$/i, platform: 'windows', kind: 'Windows installer for IT (MSI)' },
  { test: /\.AppImage$/i, platform: 'linux', kind: 'Linux AppImage' },
  { test: /\.deb$/i, platform: 'linux', kind: 'Debian / Ubuntu package (.deb)' },
  { test: /\.rpm$/i, platform: 'linux', kind: 'Fedora / Red Hat package (.rpm)' },
];

export function parseRelease(tag: string, assets: ReleaseAsset[]): MotivRelease {
  const all: Download[] = [];
  for (const k of KINDS) {
    for (const a of assets) {
      if (!k.test.test(a.name)) continue;
      const d: Download = { platform: k.platform, label: PLATFORM_LABEL[k.platform], kind: k.kind, name: a.name, url: a.url, size: a.size };
      if (k.platform === 'mac') {
        d.arch = macArch(a.name);
        d.kind = `Mac installer (${MAC_ARCH_LABEL[d.arch]})`;
      }
      all.push(d);
    }
  }
  const order: MacArch[] = ['universal', 'apple-silicon', 'intel'];
  const mac = all.filter((d) => d.platform === 'mac').sort((a, b) => order.indexOf(a.arch!) - order.indexOf(b.arch!));
  const primary: MotivRelease['primary'] = {};
  for (const d of [...mac, ...all]) primary[d.platform] ??= d;
  return { version: tag.replace(/^v/, ''), primary, all, mac };
}

/** Chip a Mac build runs on, from its file name. Unmarked builds count as universal. */
export function macArch(name: string): MacArch {
  if (/(aarch64|arm64|apple[-_]?silicon)/i.test(name)) return 'apple-silicon';
  if (/(x64|x86_64|amd64|intel)/i.test(name)) return 'intel';
  return 'universal';
}

/** Best guess from a User-Agent header. Phones and tablets get null. */
export function detectPlatform(userAgent: string | null | undefined): Platform | null {
  const ua = userAgent || '';
  if (/iPhone|iPad|iPod|Android/i.test(ua)) return null;
  if (/Windows/i.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
  if (/Linux|X11|CrOS/i.test(ua)) return 'linux';
  return null;
}

export function formatSize(bytes: number): string {
  return `${Math.round(bytes / 1_000_000)} MB`;
}
