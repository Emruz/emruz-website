import 'server-only';
import { assistantName, db, siteKey } from './host';
import { brandedBots, COLOR, pickBot, type Route } from './routing';
import type { ChatSite } from './sites';

/**
 * Bots (#100): a name, greeting and color, answering from one or more knowledge bases of the
 * same organization, in order. A site's routes pick the bot for each page.
 */

export interface BotKb {
  id: string;
  key: string;
  source: 'github' | 'db';
}

export interface Bot {
  id: string;
  org: string;
  key: string;
  name: string;
  greeting: string | null;
  color: string | null;
  /** The words on the chat button (#103). */
  launcher: string | null;
  kbs: BotKb[];
}

/** What the widget shows of a bot. */
export interface BotView {
  key: string;
  name: string;
  greeting: string | null;
  color: string | null;
  launcher: string | null;
}

export const botView = (b: Bot): BotView => ({ key: b.key, name: b.name, greeting: b.greeting, color: b.color && COLOR.test(b.color) ? b.color : null, launcher: b.launcher });

interface SiteBots {
  bots: Bot[];
  routes: Route[];
  fallback: string | null;
}

const TTL_MS = 30_000;
const cache = new Map<string, { at: number; v: SiteBots }>();
export const clearBotCache = () => cache.clear();

/** A site's active bots (its organization's), its routes and its default bot. */
export async function siteBots(site: Pick<ChatSite, 'key' | 'org'>): Promise<SiteBots> {
  const hit = cache.get(site.key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.v;
  const sql = db();
  // Knowledge bases come only from the bot's own organization, in the bot's order
  const bots = await sql<Bot[]>`
    select b.id, b.org, b.key, b.name, b.greeting, b.color, b.launcher,
      coalesce((select json_agg(json_build_object('id', k.id, 'key', k.key, 'source', k.source) order by array_position(b.kbs, k.id))
        from chat_kbs k where k.id = any(b.kbs) and k.org = b.org), '[]') as kbs
    from chat_bots b where b.org = ${site.org} and b.active`;
  const routes = await sql<Route[]>`
    select r.position, r.match, r.path, b.key as bot from chat_routes r join chat_bots b on b.id = r.bot and b.org = ${site.org}
    where r.site = ${site.key} order by r.position`;
  const [d] = await sql<{ key: string }[]>`
    select b.key from chat_sites s join chat_bots b on b.id = s.default_bot and b.org = s.org where s.key = ${site.key}`;
  // The host's own site: its default bot shows the host's assistant name (#101, emruz-brand on emruz.com)
  const named = brandedBots(bots, site.key === siteKey() ? (d?.key ?? null) : null, assistantName());
  const v = { bots: named, routes, fallback: d?.key ?? bots[0]?.key ?? null };
  cache.set(site.key, { at: Date.now(), v });
  return v;
}

/** The bot for a page of a site, or null when the site has none. */
export async function botFor(site: Pick<ChatSite, 'key' | 'org'>, path: string | null, forced: string | null): Promise<Bot | null> {
  const { bots, routes, fallback } = await siteBots(site);
  const key = pickBot({ routes, path, forced, bots: bots.map((b) => b.key), fallback });
  return bots.find((b) => b.key === key) ?? null;
}
