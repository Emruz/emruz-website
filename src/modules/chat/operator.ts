import 'server-only';
import { db, logEvent, randomToken, sendEmail, sha256, siteUrl } from './host';
import { clearBotCache } from './bots';
import { clearLiveCache } from './kb-db';
import { clearSiteCache } from './sites';
import { INVITE_DAYS } from './org-admin';
import { OPERATOR_DAYS, canSuspend, checkNewOrg } from './operator-core';

/**
 * Chat operator (#105): Emruz admins see every organization and its usage, suspend and resume
 * one, and set up a customer by hand. Callers check that the account is a site admin and, for
 * changes, signed in recently. Every change is recorded with logEvent (detail.org) and the
 * admin as actor.
 */

export interface Operator {
  id: string;
  email: string;
}

export interface OperatorOrg {
  key: string;
  name: string;
  kind: 'host' | 'customer';
  active: boolean;
  created_at: Date;
  sites: number;
  bots: number;
  kbs: number;
  entries: number;
  members: number;
  questions: number;
  leads: number;
}

const actor = (op: Operator) => `admin:${op.email}`;
const audit = (op: Operator, kind: string, org: string, detail: Record<string, unknown> = {}) =>
  logEvent(kind, { org, ...detail }, { accountId: op.id, actor: actor(op) });

/** Every organization with its counts and the last OPERATOR_DAYS days of use. Emruz first. */
export async function operatorOrgs(key?: string): Promise<OperatorOrg[]> {
  return db()<OperatorOrg[]>`
    select o.key, o.name, o.kind, o.active, o.created_at,
      (select count(*)::int from chat_sites s where s.org = o.key) as sites,
      (select count(*)::int from chat_bots b where b.org = o.key) as bots,
      (select count(*)::int from chat_kbs k where k.org = o.key) as kbs,
      (select count(*)::int from chat_kbs k join chat_kb_entries e on e.kb = k.id
        where k.org = o.key and k.source = 'db' and e.version = coalesce(
          (select v.version from chat_kb_versions v where v.kb = k.id and v.version = k.hold),
          (select v.version from chat_kb_versions v where v.kb = k.id and v.published_at is not null order by v.published_at desc, v.version desc limit 1))) as entries,
      (select count(*)::int from chat_members m where m.org = o.key) as members,
      (select count(*)::int from chat_logs l where l.org = o.key and l.at > now() - make_interval(days => ${OPERATOR_DAYS})) as questions,
      (select count(*)::int from chat_leads l where l.org = o.key and l.status = 'confirmed' and l.created_at > now() - make_interval(days => ${OPERATOR_DAYS})) as leads
    from chat_orgs o
    where ${key ?? null}::text is null or o.key = ${key ?? null}
    order by o.kind = 'host' desc, o.name`;
}

export interface OperatorOrgDetail {
  org: OperatorOrg;
  sites: { key: string; name: string; allowed_origins: string[]; active: boolean; default_bot: string | null }[];
  bots: { key: string; name: string; active: boolean; kbs: string[] }[];
  kbs: { key: string; name: string; source: 'github' | 'db'; hold: string | null }[];
  members: { account_id: string; role: 'owner' | 'editor'; created_at: Date }[];
  invites: { email: string; role: 'owner' | 'editor'; created_at: Date; expires_at: Date }[];
  lastQuestion: Date | null;
}

/** One organization's sites, bots, knowledge bases, members and open invites. Null when there is no such organization. */
export async function operatorOrg(key: string): Promise<OperatorOrgDetail | null> {
  const [org] = await operatorOrgs(key);
  if (!org) return null;
  const sql = db();
  const [sites, bots, kbs, members, invites, [last]] = await Promise.all([
    sql<OperatorOrgDetail['sites']>`
      select s.key, s.name, s.allowed_origins, s.active, b.key as default_bot
      from chat_sites s left join chat_bots b on b.id = s.default_bot and b.org = s.org
      where s.org = ${key} order by s.name`,
    sql<OperatorOrgDetail['bots']>`
      select b.key, b.name, b.active,
        coalesce((select array_agg(k.key order by array_position(b.kbs, k.id)) from chat_kbs k where k.id = any(b.kbs) and k.org = b.org), '{}') as kbs
      from chat_bots b where b.org = ${key} order by b.name`,
    sql<OperatorOrgDetail['kbs']>`select k.key, k.name, k.source, k.hold from chat_kbs k where k.org = ${key} order by k.name`,
    sql<OperatorOrgDetail['members']>`select account_id, role, created_at from chat_members where org = ${key} order by role, created_at`,
    sql<OperatorOrgDetail['invites']>`
      select email, role, created_at, expires_at from chat_invites
      where org = ${key} and accepted_at is null and revoked_at is null and expires_at > now() order by created_at desc`,
    sql<{ at: Date | null }[]>`select max(at) as at from chat_logs where org = ${key}`,
  ]);
  return { org, sites, bots, kbs, members, invites, lastQuestion: last?.at ?? null };
}

type Result = { ok: true } | { ok: false; error: string };

/**
 * Suspend (active false) or resume a customer organization. While suspended, its sites are unknown
 * to the chat and the embed (getSite), its digest is skipped and its members can only read.
 * Caches on this server are cleared now; other servers catch up within 30 seconds.
 */
export async function setOrgActive(op: Operator, key: string, active: boolean): Promise<Result> {
  const [org] = await db()<{ kind: string; active: boolean }[]>`select kind, active from chat_orgs where key = ${key}`;
  if (!org) return { ok: false, error: 'No such organization.' };
  if (!canSuspend(org)) return { ok: false, error: "Emruz's own organization can't be suspended." };
  if (org.active === active) return { ok: true };
  const r = await db()`update chat_orgs set active = ${active} where key = ${key} and kind = 'customer' and active = ${!active}`;
  if (!r.count) return { ok: true };
  clearSiteCache();
  clearBotCache();
  clearLiveCache();
  await audit(op, active ? 'chat_org_resumed' : 'chat_org_suspended', key);
  return { ok: true };
}

/** A new customer organization, and an owner invitation to the address given. */
export async function createOrg(op: Operator, input: { key: string; name: string; owner: string }): Promise<Result & { key?: string }> {
  const c = checkNewOrg(input);
  if (!c.ok) return c;
  const { key, name, owner } = c.value;
  const token = randomToken();
  const made = await db().begin(async (tx) => {
    const rows = await tx`insert into chat_orgs (key, name, kind) values (${key}, ${name}, 'customer') on conflict (key) do nothing returning key`;
    if (!rows.length) return false;
    await tx`insert into chat_invites (org, email, role, token_hash, invited_by, expires_at)
      values (${key}, ${owner}, 'owner', ${sha256(token)}, ${actor(op)}, now() + make_interval(days => ${INVITE_DAYS}))`;
    return true;
  });
  if (!made) return { ok: false, error: 'That key is taken. Choose another.' };
  await audit(op, 'chat_org_created', key, { name, owner });
  await sendEmail(
    owner,
    `You're invited to manage ${name}'s chat`,
    `Emruz set up the website chat for ${name} and invited you to manage it as an owner.\n\n` +
      `Accept here, signing in with this email address (${owner}):\n${siteUrl()}/chat-admin/invite/${token}\n\n` +
      `The link works once and expires in ${INVITE_DAYS} days. If you weren't expecting this, ignore it.`,
  );
  return { ok: true, key };
}
