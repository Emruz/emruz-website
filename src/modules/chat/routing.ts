// Page routing (#100): which bot answers on which page of a site. Pure, so tests load it directly.

export interface Route {
  position: number;
  match: 'prefix' | 'pattern';
  path: string;
  /** Bot key. */
  bot: string;
}

export const BOT_KEY = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const MAX_PATH = 300;
export const COLOR = /^#[0-9a-f]{6}$/;

/** A page path as the chat uses it: from "/", no query or fragment, no "..", or null. */
export function cleanPath(p: unknown): string | null {
  if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//') || p.length > MAX_PATH) return null;
  const path = p.split(/[?#]/)[0];
  if (!/^\/[A-Za-z0-9/_.~%-]*$/.test(path) || path.split('/').includes('..')) return null;
  return path;
}

/** One segment against a part with * (any characters but /). Linear-time, no regex. */
function segmentMatches(part: string, seg: string): boolean {
  let p = 0, s = 0, star = -1, mark = 0;
  while (s < seg.length) {
    if (p < part.length && part[p] !== '*' && part[p] === seg[s]) {
      p++;
      s++;
    } else if (p < part.length && part[p] === '*') {
      star = p++;
      mark = s;
    } else if (star >= 0) {
      p = star + 1;
      s = ++mark;
    } else return false;
  }
  while (p < part.length && part[p] === '*') p++;
  return p === part.length;
}

/**
 * A glob against a path, by segment: ** is any number of segments, * any characters within one.
 * Built without regular expressions, so no pattern can make it slow (patterns are 200
 * characters at most and paths 300).
 */
export function globMatches(glob: string, path: string): boolean {
  const g = glob.split('/');
  const p = path.split('/');
  // can[i][j]: g[i..] matches p[j..]
  const can: boolean[][] = Array.from({ length: g.length + 1 }, () => new Array<boolean>(p.length + 1).fill(false));
  can[g.length][p.length] = true;
  for (let i = g.length - 1; i >= 0; i--) {
    for (let j = p.length; j >= 0; j--) {
      can[i][j] = g[i] === '**' ? can[i + 1][j] || (j < p.length && can[i][j + 1]) : j < p.length && segmentMatches(g[i], p[j]) && can[i + 1][j + 1];
    }
  }
  return can[0][0];
}

/** Does a route match the path? A prefix matches itself and anything under it, on a segment boundary. */
export function routeMatches(r: Pick<Route, 'match' | 'path'>, path: string): boolean {
  if (r.match === 'pattern') return globMatches(r.path, path);
  const base = r.path.replace(/\/+$/, '');
  return base === '' || path === base || path.startsWith(`${base}/`);
}

/**
 * The bot for a page: a forced bot when it is one of the site's bots, else the first matching
 * route by position, else the site's default. Null when there is none.
 */
export function pickBot(opts: { routes: Route[]; path: string | null; forced: string | null; bots: string[]; fallback: string | null }): string | null {
  const { routes, path, forced, bots, fallback } = opts;
  if (forced && bots.includes(forced)) return forced;
  if (path) {
    const hit = [...routes].sort((a, b) => a.position - b.position).find((r) => bots.includes(r.bot) && routeMatches(r, path));
    if (hit) return hit.bot;
  }
  return fallback && bots.includes(fallback) ? fallback : null;
}

/** Customer versions: v1, v2... */
/** Give the bot with key `defaultKey` the host's assistant name (#101); unchanged when either is missing. */
export function brandedBots<B extends { key: string; name: string }>(bots: B[], defaultKey: string | null, name: string | null): B[] {
  if (!defaultKey || !name) return bots;
  return bots.map((b) => (b.key === defaultKey ? { ...b, name } : b));
}

export const DB_VERSION = /^v[1-9][0-9]{0,5}$/;
export const nextDbVersion = (published: string[]) => `v${Math.max(0, ...published.filter((v) => DB_VERSION.test(v)).map((v) => Number(v.slice(1)))) + 1}`;
