// Chat settings (#103): checks for what owners type in. Pure, so tests load it directly.
import { BOT_KEY, COLOR, globMatches, pickBot, type Route } from './routing';

export const MAX_ORIGINS = 10;
export const MAX_ROUTES = 50;
export const MAX_BOT_KBS = 5;
export const ROUTE_PATH = /^\/[A-Za-z0-9/_.*~-]{0,200}$/;
export const KEY = BOT_KEY;

type Check<T> = { ok: true; value: T } | { ok: false; error: string };
const bad = (error: string) => ({ ok: false as const, error });

/**
 * Allowed origins, one per line or comma: exact https origins (scheme, host and port), or
 * http://localhost for testing. Paths are dropped, case is folded, duplicates removed.
 */
export function parseOrigins(text: string): Check<string[]> {
  const out: string[] = [];
  for (const raw of text.split(/[\s,]+/).filter(Boolean)) {
    let u: URL;
    try {
      u = new URL(raw);
    } catch {
      return bad(`${raw.slice(0, 80)} isn't a web address. Use https://www.example.com.`);
    }
    const local = u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname);
    if (u.protocol !== 'https:' && !local) return bad(`${u.origin} must start with https:// (http only for localhost).`);
    if (u.username || u.password) return bad(`${raw.slice(0, 80)} can't include a user name or password.`);
    if (u.hostname.includes('*')) return bad('Wildcards aren\'t allowed: list each origin.');
    if (!out.includes(u.origin)) out.push(u.origin);
  }
  if (out.length > MAX_ORIGINS) return bad(`At most ${MAX_ORIGINS} origins.`);
  return { ok: true, value: out };
}

export function checkPrivacyUrl(text: string): Check<string | null> {
  const t = text.trim();
  if (!t) return { ok: true, value: null };
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return bad('The privacy link must be a full address, like https://www.example.com/privacy.');
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.href.length > 300) return bad('The privacy link must be an https:// address, up to 300 characters.');
  return { ok: true, value: u.href };
}

const EMAIL = /^[^\s@,;<>"]{1,64}@[^\s@,;<>"]{1,190}\.[^\s@,;<>"]{2,}$/;
export function checkEmail(text: string): Check<string | null> {
  const t = text.trim().toLowerCase();
  if (!t) return { ok: true, value: null };
  return EMAIL.test(t) && t.length <= 254 ? { ok: true, value: t } : bad('Enter a valid email address for leads.');
}

export function checkKey(text: string, what: string): Check<string> {
  const t = text.trim();
  return KEY.test(t) ? { ok: true, value: t } : bad(`The ${what} key must be lowercase letters, numbers and dashes, up to 40, starting with a letter or number.`);
}

export interface BotInput {
  name: string;
  greeting: string | null;
  color: string | null;
  launcher: string | null;
}

export function checkBot(input: { name: string; greeting: string; color: string; launcher: string }): Check<BotInput> {
  const name = input.name.replace(/\s+/g, ' ').trim();
  if (!name || name.length > 60) return bad('The name is required, up to 60 characters.');
  const greeting = input.greeting.replace(/\s+/g, ' ').trim() || null;
  if (greeting && greeting.length > 300) return bad('The greeting can be up to 300 characters.');
  const color = input.color.trim().toLowerCase() || null;
  if (color && !COLOR.test(color)) return bad('The color must be a hex color like #0f766e.');
  const launcher = input.launcher.replace(/\s+/g, ' ').trim() || null;
  if (launcher && launcher.length > 30) return bad('The button text can be up to 30 characters.');
  return { ok: true, value: { name, greeting, color, launcher } };
}

export interface RouteInput {
  match: 'prefix' | 'pattern';
  path: string;
  bot: string;
}

/** Route rules in order. Each path starts with /; a pattern uses * within a segment and ** across. */
export function checkRoutes(rules: RouteInput[], bots: string[]): Check<RouteInput[]> {
  if (rules.length > MAX_ROUTES) return bad(`At most ${MAX_ROUTES} rules.`);
  const out: RouteInput[] = [];
  for (const [i, r] of rules.entries()) {
    const path = r.path.trim();
    if (!path && !r.bot) continue;
    if (!ROUTE_PATH.test(path)) return bad(`Rule ${i + 1}: the path must start with / and use letters, numbers and / _ . ~ - * only.`);
    if (path.split('/').includes('..')) return bad(`Rule ${i + 1}: the path can't contain "..".`);
    if (r.match !== 'prefix' && r.match !== 'pattern') return bad(`Rule ${i + 1}: choose prefix or pattern.`);
    if (r.match === 'prefix' && path.includes('*')) return bad(`Rule ${i + 1}: use "pattern" for a path with *.`);
    if (!bots.includes(r.bot)) return bad(`Rule ${i + 1}: choose one of your bots.`);
    out.push({ match: r.match, path, bot: r.bot });
  }
  return { ok: true, value: out };
}

/** Which bot answers on a path, exactly as the chat picks it. */
export function testRoute(rules: RouteInput[], path: string, bots: string[], fallback: string | null): string | null {
  const routes: Route[] = rules.map((r, i) => ({ position: (i + 1) * 10, ...r }));
  return pickBot({ routes, path, forced: null, bots, fallback });
}

/** The snippet a site adds to its pages, shown as text (React escapes it), never rendered as HTML. */
export function embedSnippet(chatOrigin: string, site: string): string {
  if (!KEY.test(site) || !/^https?:\/\/[A-Za-z0-9.:-]+$/.test(chatOrigin)) throw new Error('Bad site key or chat origin');
  // nosemgrep: javascript.lang.security.html-in-template-string the key and origin are checked above, and the result is shown as text
  return `<script src="${chatOrigin}/chat/embed.js" data-site="${site}" async></script>`;
}

export { globMatches };
