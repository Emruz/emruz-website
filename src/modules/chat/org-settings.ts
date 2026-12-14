import 'server-only';
import { assistantName, db, logEvent, siteKey, siteUrl } from './host';
import { clearBotCache } from './bots';
import { clearSiteCache } from './sites';
import { writable, type OrgCtx } from './org-admin';
import {
  MAX_BOT_KBS,
  checkBot,
  checkEmail,
  checkKey,
  checkPrivacyUrl,
  checkRoutes,
  embedSnippet,
  parseOrigins,
  testRoute,
  type RouteInput,
} from './settings-core';

/**
 * Site, bot and route settings for customers (#103). Like org-admin.ts, every function takes an
 * OrgCtx and every query is scoped to ctx.org; changes are for owners. Bots and sites are cached
 * for 30 seconds, so the chat picks up a change within a minute.
 */

type Result = { ok: true } | { ok: false; error: string };

function ownerOnly(ctx: OrgCtx) {
  if (ctx.role !== 'owner') throw new Error('Only owners can change settings.');
}
const actor = (ctx: OrgCtx) => `member:${ctx.email}`;
const audit = (ctx: OrgCtx, kind: string, detail: Record<string, unknown> = {}) => logEvent(kind, { org: ctx.org, ...detail }, { accountId: ctx.accountId, actor: actor(ctx) });
const changed = () => {
  clearBotCache();
  clearSiteCache();
};

// ---------- Sites ----------

export interface OrgSite {
  key: string;
  name: string;
  allowed_origins: string[];
  lead_to: string | null;
  privacy_url: string | null;
  active: boolean;
  default_bot: string | null;
  snippet: string;
}

export async function orgSites(ctx: OrgCtx): Promise<OrgSite[]> {
  const rows = await db()<Omit<OrgSite, 'snippet'>[]>`
    select s.key, s.name, s.allowed_origins, s.lead_to, s.privacy_url, s.active, b.key as default_bot
    from chat_sites s left join chat_bots b on b.id = s.default_bot and b.org = s.org
    where s.org = ${ctx.org} order by s.name`;
  return rows.map((r) => ({ ...r, snippet: embedSnippet(siteUrl(), r.key) }));
}

export async function orgSite(ctx: OrgCtx, key: string): Promise<OrgSite | null> {
  return (await orgSites(ctx)).find((s) => s.key === key) ?? null;
}

export async function saveSite(
  ctx: OrgCtx,
  input: { key: string; name: string; origins: string; leadTo: string; privacyUrl: string; active: boolean },
  isNew: boolean,
): Promise<Result & { key?: string }> {
  writable(ctx);
  ownerOnly(ctx);
  const key = checkKey(input.key, 'site');
  if (!key.ok) return key;
  const name = input.name.replace(/\s+/g, ' ').trim();
  if (!name || name.length > 80) return { ok: false, error: 'The name is required, up to 80 characters.' };
  const origins = parseOrigins(input.origins);
  if (!origins.ok) return origins;
  const lead = checkEmail(input.leadTo);
  if (!lead.ok) return lead;
  const privacy = checkPrivacyUrl(input.privacyUrl);
  if (!privacy.ok) return privacy;
  const sql = db();
  if (isNew) {
    // Site keys are shared by every organization, since the snippet names only the site
    const made = await sql`insert into chat_sites (key, name, org, allowed_origins, lead_to, privacy_url, active)
      values (${key.value}, ${name}, ${ctx.org}, ${origins.value}, ${lead.value}, ${privacy.value}, ${input.active})
      on conflict (key) do nothing returning key`;
    if (!made.length) return { ok: false, error: `The site key ${key.value} is taken. Choose another.` };
  } else {
    const r = await sql`update chat_sites set name = ${name}, allowed_origins = ${origins.value}, lead_to = ${lead.value},
      privacy_url = ${privacy.value}, active = ${input.active} where key = ${key.value} and org = ${ctx.org}`;
    if (!r.count) return { ok: false, error: 'No such site.' };
  }
  changed();
  await audit(ctx, isNew ? 'chat_site_added' : 'chat_site_saved', { site: key.value, origins: origins.value.length, active: input.active });
  return { ok: true, key: key.value };
}

// ---------- Bots and knowledge bases ----------

export interface OrgBot {
  key: string;
  name: string;
  greeting: string | null;
  color: string | null;
  launcher: string | null;
  active: boolean;
  kbs: string[];
  usedBy: string[];
  /** The name the chat shows instead of `name`: the host's assistant name on the host site's default bot (#101). */
  shownName: string | null;
}

export async function orgBots(ctx: OrgCtx): Promise<OrgBot[]> {
  const rows = await db()<(Omit<OrgBot, 'shownName'> & { hostDefault: boolean })[]>`
    select b.key, b.name, b.greeting, b.color, b.launcher, b.active,
      exists (select 1 from chat_sites s where s.key = ${siteKey()} and s.org = b.org and s.default_bot = b.id) as "hostDefault",
      coalesce((select array_agg(k.key order by array_position(b.kbs, k.id)) from chat_kbs k where k.id = any(b.kbs) and k.org = b.org), '{}') as kbs,
      coalesce((select array_agg(distinct s.key) from chat_sites s
        where s.org = b.org and (s.default_bot = b.id or exists (select 1 from chat_routes r where r.site = s.key and r.bot = b.id))), '{}') as "usedBy"
    from chat_bots b where b.org = ${ctx.org} order by b.name`;
  const name = assistantName();
  return rows.map(({ hostDefault, ...b }) => ({ ...b, shownName: hostDefault && name ? name : null }));
}

export async function orgKbChoices(ctx: OrgCtx): Promise<{ key: string; name: string }[]> {
  return db()<{ key: string; name: string }[]>`select key, name from chat_kbs where org = ${ctx.org} and source = 'db' order by name`;
}

export async function saveBot(
  ctx: OrgCtx,
  input: { key: string; name: string; greeting: string; color: string; launcher: string; kbs: string[]; active: boolean },
  isNew: boolean,
): Promise<Result & { key?: string }> {
  writable(ctx);
  ownerOnly(ctx);
  const key = checkKey(input.key, 'bot');
  if (!key.ok) return key;
  const b = checkBot(input);
  if (!b.ok) return b;
  const sql = db();
  // Knowledge bases from this organization only, in the order chosen
  const wanted = [...new Set(input.kbs.filter(Boolean))];
  if (wanted.length > MAX_BOT_KBS) return { ok: false, error: `A bot answers from at most ${MAX_BOT_KBS} knowledge bases.` };
  const found = await sql<{ id: string; key: string }[]>`select id, key from chat_kbs where org = ${ctx.org} and source = 'db' and key = any(${wanted})`;
  if (found.length !== wanted.length) return { ok: false, error: 'Choose your own knowledge bases.' };
  const ids = wanted.map((k) => found.find((f) => f.key === k)!.id);
  if (!ids.length) return { ok: false, error: 'Choose at least one knowledge base for the bot to answer from.' };
  if (isNew) {
    const made = await sql`insert into chat_bots (org, key, name, greeting, color, launcher, kbs, active)
      values (${ctx.org}, ${key.value}, ${b.value.name}, ${b.value.greeting}, ${b.value.color}, ${b.value.launcher}, ${ids}::uuid[], ${input.active})
      on conflict (org, key) do nothing returning key`;
    if (!made.length) return { ok: false, error: `You already have a bot called ${key.value}.` };
  } else {
    if (!input.active) {
      const [used] = await sql<{ sites: string[] | null }[]>`
        select array_agg(distinct s.key) as sites from chat_bots b join chat_sites s on s.org = b.org
        where b.org = ${ctx.org} and b.key = ${key.value}
          and (s.default_bot = b.id or exists (select 1 from chat_routes r where r.site = s.key and r.bot = b.id))`;
      if (used?.sites?.length) return { ok: false, error: `This bot is used on ${used.sites.join(', ')}. Change those routes or defaults first.` };
    }
    const r = await sql`update chat_bots set name = ${b.value.name}, greeting = ${b.value.greeting}, color = ${b.value.color},
      launcher = ${b.value.launcher}, kbs = ${ids}::uuid[], active = ${input.active} where org = ${ctx.org} and key = ${key.value}`;
    if (!r.count) return { ok: false, error: 'No such bot.' };
  }
  changed();
  await audit(ctx, isNew ? 'chat_bot_added' : 'chat_bot_saved', { bot: key.value, kbs: wanted, active: input.active });
  return { ok: true, key: key.value };
}

export async function createKb(ctx: OrgCtx, input: { key: string; name: string }): Promise<Result & { key?: string }> {
  writable(ctx);
  ownerOnly(ctx);
  const key = checkKey(input.key, 'knowledge base');
  if (!key.ok) return key;
  const name = input.name.replace(/\s+/g, ' ').trim();
  if (!name || name.length > 80) return { ok: false, error: 'The name is required, up to 80 characters.' };
  const made = await db()`insert into chat_kbs (org, key, name, source) values (${ctx.org}, ${key.value}, ${name}, 'db')
    on conflict (org, key) do nothing returning id`;
  if (!made.length) return { ok: false, error: `You already have a knowledge base called ${key.value}.` };
  await audit(ctx, 'chat_kb_added', { kb: key.value });
  return { ok: true, key: key.value };
}

// ---------- Routes ----------

export async function siteRoutes(ctx: OrgCtx, site: string): Promise<RouteInput[]> {
  return db()<RouteInput[]>`
    select r.match, r.path, b.key as bot from chat_routes r
    join chat_sites s on s.key = r.site and s.org = ${ctx.org}
    join chat_bots b on b.id = r.bot and b.org = ${ctx.org}
    where r.site = ${site} order by r.position`;
}

/** Replace a site's routes and default bot, in order. */
export async function saveRoutes(ctx: OrgCtx, site: string, rules: RouteInput[], defaultBot: string | null): Promise<Result> {
  writable(ctx);
  ownerOnly(ctx);
  const sql = db();
  const bots = await sql<{ id: string; key: string }[]>`select id, key from chat_bots where org = ${ctx.org} and active`;
  const keys = bots.map((b) => b.key);
  const r = checkRoutes(rules, keys);
  if (!r.ok) return r;
  if (defaultBot && !keys.includes(defaultBot)) return { ok: false, error: 'Choose one of your bots as the default.' };
  const idOf = (k: string) => bots.find((b) => b.key === k)!.id;
  const done = await sql.begin(async (tx) => {
    const [s] = await tx`select key from chat_sites where key = ${site} and org = ${ctx.org} for update`;
    if (!s) return false;
    await tx`delete from chat_routes where site = ${site}`;
    for (const [i, rule] of r.value.entries()) {
      await tx`insert into chat_routes (site, position, match, path, bot) values (${site}, ${(i + 1) * 10}, ${rule.match}, ${rule.path}, ${idOf(rule.bot)})`;
    }
    await tx`update chat_sites set default_bot = ${defaultBot ? idOf(defaultBot) : null} where key = ${site} and org = ${ctx.org}`;
    return true;
  });
  if (!done) return { ok: false, error: 'No such site.' };
  changed();
  await audit(ctx, 'chat_routes_saved', { site, rules: r.value.length, default: defaultBot });
  return { ok: true };
}

/** Which bot answers on a path of a site, with the saved routes. */
export async function whichBot(ctx: OrgCtx, site: OrgSite, path: string): Promise<string | null> {
  const rules = await siteRoutes(ctx, site.key);
  const bots = (await orgBots(ctx)).filter((b) => b.active).map((b) => b.key);
  return testRoute(rules, path, bots, site.default_bot);
}
