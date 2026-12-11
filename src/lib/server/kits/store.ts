import 'server-only';
import { db } from '../db';
import { securityEvent } from '../alerts';
import { siteSettings } from '../settings';
import { REFRESH_TTL_SECONDS, type AppLimit, type ClientRecord, type CodeRecord, type GrantRecord, type OAuthStore, type RefreshUse } from './oauth-core';
import type { Entitlement } from './content-core';
import { suiteKitsFor } from '../suite';

/** Postgres storage for the OAuth server (migration 021). */
export const oauthStore: OAuthStore = {
  async insertClient(c: ClientRecord, ip: string) {
    await db()`insert into oauth_clients (id, client_name, redirect_uris, created_ip) values (${c.id}, ${c.clientName}, ${c.redirectUris}, ${ip})`;
  },
  async getClient(id: string) {
    const [r] = await db()<{ id: string; client_name: string | null; redirect_uris: string[] }[]>`
      select id, client_name, redirect_uris from oauth_clients where id = ${id}`;
    return r ? { id: r.id, clientName: r.client_name, redirectUris: r.redirect_uris } : null;
  },
  async insertCode(c: CodeRecord) {
    await db()`
      insert into oauth_codes (code_hash, account_id, client_id, redirect_uri, code_challenge, scope, expires_at)
      values (${c.codeHash}, ${c.accountId}, ${c.clientId}, ${c.redirectUri}, ${c.codeChallenge}, ${c.scope}, ${new Date(c.expiresAt)})`;
  },
  async takeCode(codeHash: string) {
    const [r] = await db()<{ account_id: string; client_id: string; redirect_uri: string; code_challenge: string; scope: string; expires_at: Date }[]>`
      delete from oauth_codes where code_hash = ${codeHash}
      returning account_id, client_id, redirect_uri, code_challenge, scope, expires_at`;
    return r
      ? { codeHash, accountId: r.account_id, clientId: r.client_id, redirectUri: r.redirect_uri, codeChallenge: r.code_challenge, scope: r.scope, expiresAt: new Date(r.expires_at).getTime() }
      : null;
  },
  async appLimit(accountId: string): Promise<AppLimit | null> {
    const [life] = await db()<{ n: number }[]>`
      select count(*)::int as n from kit_entitlements where account_id = ${accountId} and kind = 'lifetime' and revoked_at is null`;
    // An Emruz Suite lifetime includes the kits lifetime, with the same connected-app limit (#140)
    if (!life.n && !(await suiteKitsFor(accountId)).some((e) => e.kind === 'lifetime')) return null;
    // A grant unused for longer than a refresh token lives can't be used again, so it doesn't count
    const [g] = await db()<{ n: number }[]>`
      select count(*)::int as n from oauth_grants
      where account_id = ${accountId} and revoked_at is null
        and coalesce(last_used_at, created_at) > now() - make_interval(secs => ${REFRESH_TTL_SECONDS})`;
    return { cap: (await siteSettings()).kitsLifetimeApps, active: g.n };
  },
  async createGrant(accountId: string, clientId: string, scope: string) {
    const [r] = await db()<{ id: string }[]>`
      insert into oauth_grants (account_id, client_id, scope, last_used_at) values (${accountId}, ${clientId}, ${scope}, now()) returning id`;
    await db()`update oauth_clients set last_used_at = now() where id = ${clientId}`;
    return r.id;
  },
  async getGrant(id: string): Promise<GrantRecord | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const [r] = await db()<{ id: string; account_id: string; client_id: string; scope: string; revoked_at: Date | null }[]>`
      select id, account_id, client_id, scope, revoked_at from oauth_grants where id = ${id}`;
    return r ? { id: r.id, accountId: r.account_id, clientId: r.client_id, scope: r.scope, revoked: !!r.revoked_at } : null;
  },
  async revokeGrant(id: string, reason: string) {
    await db()`update oauth_grants set revoked_at = now(), revoked_reason = ${reason} where id = ${id} and revoked_at is null`;
    await db()`delete from oauth_refresh_tokens where grant_id = ${id}`;
    if (reason === 'refresh_reuse') void securityEvent('kits_refresh_reuse', { grant: id });
  },
  async insertRefresh(tokenHash: string, grantId: string, expiresAt: number) {
    await db()`insert into oauth_refresh_tokens (token_hash, grant_id, expires_at) values (${tokenHash}, ${grantId}, ${new Date(expiresAt)})`;
    await db()`update oauth_grants set last_used_at = now() where id = ${grantId}`;
  },
  async useRefresh(tokenHash: string, now: number): Promise<RefreshUse> {
    // Only one request can flip used_at from null, so a token is good exactly once
    const [first] = await db()<{ grant_id: string; expired: boolean }[]>`
      update oauth_refresh_tokens set used_at = now()
      where token_hash = ${tokenHash} and used_at is null
      returning grant_id, (expires_at <= ${new Date(now)}) as expired`;
    if (first) return first.expired ? { status: 'expired' } : { status: 'ok', grantId: first.grant_id };
    const [seen] = await db()<{ grant_id: string }[]>`select grant_id from oauth_refresh_tokens where token_hash = ${tokenHash}`;
    return seen ? { status: 'used', grantId: seen.grant_id } : { status: 'missing' };
  },
  async refreshGrant(tokenHash: string) {
    const [r] = await db()<{ grant_id: string }[]>`select grant_id from oauth_refresh_tokens where token_hash = ${tokenHash}`;
    return r?.grant_id ?? null;
  },
  async audit(kind, f) {
    await db()`
      insert into mcp_audit (kind, account_id, client_id, grant_id, ip, detail)
      values (${kind}, ${f.accountId ?? null}, ${f.clientId ?? null}, ${f.grantId ?? null}, ${f.ip ?? null}, ${f.detail ? db().json(f.detail as never) : null})`;
  },
};

/** Active entitlements, read fresh on every MCP call. An Emruz Suite grants every pack while it grants a Motiv lease (#140). */
export async function entitlementsFor(accountId: string): Promise<(Entitlement & { kind: OwnedKit['kind'] })[]> {
  const [rows, suite] = await Promise.all([
    db()<{ pack: string; through_ref: string | null; kind: OwnedKit['kind'] }[]>`
      select pack, through_ref, kind from kit_entitlements where account_id = ${accountId} and revoked_at is null`,
    suiteKitsFor(accountId),
  ]);
  return [...rows.map((r) => ({ pack: r.pack, throughRef: r.through_ref, kind: r.kind })), ...suite];
}

export interface OwnedKit {
  id: string;
  pack: string;
  throughRef: string | null;
  kind: 'once' | 'subscription' | 'lifetime' | null;
  /** A Stripe customer, so billing can be managed in the Customer Portal. */
  billing: boolean;
  /** Included with Emruz Suite (#140); billing is managed with the suite under Motiv. */
  suite?: boolean;
}

/** The account's active kits, for the account page (#68). */
export async function ownedKits(accountId: string): Promise<OwnedKit[]> {
  const rows = await db()<{ id: string; pack: string; through_ref: string | null; kind: OwnedKit['kind']; stripe_customer_id: string | null }[]>`
    select id, pack, through_ref, kind, stripe_customer_id from kit_entitlements
    where account_id = ${accountId} and revoked_at is null order by granted_at`;
  const suite = (await suiteKitsFor(accountId)).map((e) => ({ id: 'suite', pack: e.pack, throughRef: null, kind: e.kind, billing: false, suite: true }));
  return [...rows.map((r) => ({ id: r.id, pack: r.pack, throughRef: r.through_ref, kind: r.kind, billing: r.kind === 'subscription' && !!r.stripe_customer_id })), ...suite];
}

export interface ConnectedApp {
  id: string;
  clientName: string | null;
  redirectHost: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

export async function connectedApps(accountId: string): Promise<ConnectedApp[]> {
  const rows = await db()<{ id: string; client_name: string | null; redirect_uris: string[]; created_at: Date; last_used_at: Date | null }[]>`
    select g.id, c.client_name, c.redirect_uris, g.created_at, g.last_used_at
    from oauth_grants g join oauth_clients c on c.id = g.client_id
    where g.account_id = ${accountId} and g.revoked_at is null
    order by coalesce(g.last_used_at, g.created_at) desc`;
  return rows.map((r) => ({
    id: r.id,
    clientName: r.client_name,
    redirectHost: hostOf(r.redirect_uris[0]),
    createdAt: r.created_at,
    lastUsedAt: r.last_used_at,
  }));
}

export function hostOf(uri: string | undefined): string {
  try {
    const u = new URL(uri ?? '');
    return u.host || u.protocol.replace(/:$/, '');
  } catch {
    return 'unknown';
  }
}

/** Revoke one of the account's own grants (account page). */
export async function revokeOwnGrant(accountId: string, grantId: string): Promise<boolean> {
  const [g] = await db()<{ client_id: string }[]>`
    update oauth_grants set revoked_at = now(), revoked_reason = 'account_revoked'
    where id = ${grantId} and account_id = ${accountId} and revoked_at is null returning client_id`;
  if (!g) return false;
  await db()`delete from oauth_refresh_tokens where grant_id = ${grantId}`;
  await oauthStore.audit('grant_revoked', { accountId, clientId: g.client_id, grantId, detail: { by: 'account' } });
  return true;
}

/** Last MCP use per grant is recorded at most once a minute. */
export async function touchGrant(grantId: string) {
  await db()`update oauth_grants set last_used_at = now() where id = ${grantId} and (last_used_at is null or last_used_at < now() - interval '1 minute')`;
}
