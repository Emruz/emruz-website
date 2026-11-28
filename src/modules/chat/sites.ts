import 'server-only';
import { chatHost, db } from './host';
import type { Audience } from './core';
import { visitorAudiences } from './embed-core';

/**
 * Sites that use the chat (#99). The host site answers as itself. Another site embeds the widget
 * (/chat/embed.js), which runs in an iframe on the host and calls the chat API with
 * x-chat-site; its visitor is public unless the site passes a visitor token it signed.
 */

export const SITE_HEADER = 'x-chat-site';
export const VISITOR_HEADER = 'x-chat-visitor';
export const SITE_KEY = /^[a-z0-9][a-z0-9-]{0,39}$/;

export interface ChatSite {
  key: string;
  name: string;
  allowed_origins: string[];
  visitor_key: string | null;
  lead_to: string | null;
}

export interface RequestContext {
  site: ChatSite;
  embedded: boolean;
  accountId: string | null;
  audiences: Audience[];
  signedIn: boolean;
}

const TTL_MS = 30_000;
const cache = new Map<string, { at: number; site: ChatSite | null }>();

export async function getSite(key: string): Promise<ChatSite | null> {
  if (!SITE_KEY.test(key)) return null;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.site;
  const [site] = await db()<ChatSite[]>`
    select key, name, allowed_origins, visitor_key, lead_to from chat_sites where key = ${key} and active`;
  cache.set(key, { at: Date.now(), site: site ?? null });
  return site ?? null;
}

/** An origin is allowed when it is listed exactly (scheme, host and port). */
export function originAllowed(site: Pick<ChatSite, 'allowed_origins'>, origin: string): boolean {
  return site.allowed_origins.includes(origin);
}

/** Who is asking: the host site's visitor, or another site's embedded visitor. Null when the site is unknown. */
export async function requestContext(req: Request): Promise<RequestContext | null> {
  const host = chatHost();
  const key = req.headers.get(SITE_HEADER);
  if (!key || key === host.siteKey) {
    const site = (await getSite(host.siteKey)) ?? { key: host.siteKey, name: host.siteKey, allowed_origins: [], visitor_key: null, lead_to: null };
    const v = await host.visitor();
    return { site, embedded: false, accountId: v.accountId, audiences: v.audiences, signedIn: !!v.accountId || v.audiences.includes('customer') };
  }
  const site = await getSite(key);
  if (!site) return null;
  const audiences = await visitorAudiences(site, req.headers.get(VISITOR_HEADER));
  return { site, embedded: true, accountId: null, audiences, signedIn: audiences.includes('customer') };
}
