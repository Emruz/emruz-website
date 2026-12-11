import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './db';
import { IS_PROD, adminEmails } from './config';
import { randomToken, sha256 } from './lease';
import { ADMIN_IDLE_MINUTES, ADMIN_SESSION_HOURS, IDLE_DAYS, SESSION_DAYS, sessionEnd, stepUpEnd } from './session-core';

const COOKIE = 'emruz_session';
/** While an admin views the site as someone else, their own session is kept here. */
const ADMIN_COOKIE = 'emruz_admin_session';
const SWITCH_HOURS = 8;

export interface Account {
  id: string;
  email: string;
  name: string | null;
  /** Emails on this account's identities that the provider or an email link verified (lowercase) */
  verifiedEmails: string[];
  /** When this session's owner last signed in (not refreshed by activity) */
  authenticatedAt: Date;
  /** Set when an admin is viewing the site as this account */
  impersonatedBy: { id: string; email: string } | null;
  /** Admin rights granted on the Staff page (active staff record with is_admin) */
  grantedAdmin: boolean;
  /** Profile photo version, null when there is none */
  avatarVersion: number | null;
  /** When the server stops accepting this session if nothing more happens (#177) */
  sessionEndsAt: Date;
}

const cookieOptions = (maxAgeSeconds: number) => ({
  httpOnly: true,
  secure: IS_PROD,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: maxAgeSeconds,
});

async function newSession(accountId: string, hours: number, impersonatedBy: string | null = null): Promise<string> {
  const token = randomToken(32);
  await db()`
    insert into sessions (token_hash, account_id, expires_at, impersonated_by)
    values (${sha256(token)}, ${accountId}, now() + make_interval(hours => ${hours}), ${impersonatedBy})`;
  return token;
}

export async function createSession(accountId: string) {
  const jar = await cookies();
  // A fresh sign-in replaces any session this browser already had (e.g. step-up)
  const old = jar.get(COOKIE)?.value;
  if (old) await db()`delete from sessions where token_hash = ${sha256(old)} and impersonated_by is null`;
  const token = await newSession(accountId, SESSION_DAYS * 24);
  jar.set(COOKIE, token, cookieOptions(SESSION_DAYS * 24 * 3600));
}

export async function currentAccount(): Promise<Account | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db()<
    {
      id: string;
      email: string;
      name: string | null;
      verified_emails: string[];
      admin_id: string | null;
      admin_email: string | null;
      created_at: Date;
      expires_at: Date;
      last_seen_at: Date;
      authenticated_at: Date;
      granted_admin: boolean;
      avatar_version: string | null;
    }[]
  >`
    select a.id, a.email, a.name, adm.id as admin_id, adm.email as admin_email,
      s.created_at, s.expires_at, s.last_seen_at, s.authenticated_at, a.avatar_version,
      exists(select 1 from staff st where st.account_id = a.id and st.active and st.is_admin) as granted_admin,
      coalesce((select array_agg(distinct lower(i.email)) from identities i
                where i.account_id = a.id and i.email_verified and i.email is not null), '{}') as verified_emails
    from sessions s join accounts a on a.id = s.account_id
    left join accounts adm on adm.id = s.impersonated_by
    where s.token_hash = ${sha256(token)} and s.expires_at > now() and a.deleted_at is null
      and s.last_seen_at > now() - make_interval(days => ${IDLE_DAYS})`;
  if (!row) return null;
  const hash = sha256(token);
  const now = Date.now();
  const account: Account = {
    id: row.id,
    email: row.email,
    name: row.name,
    verifiedEmails: row.verified_emails ?? [],
    authenticatedAt: new Date(row.authenticated_at),
    impersonatedBy: row.admin_id ? { id: row.admin_id, email: row.admin_email! } : null,
    grantedAdmin: !!row.granted_admin,
    avatarVersion: row.avatar_version ? Number(row.avatar_version) : null,
    sessionEndsAt: new Date(0),
  };
  // Admin sessions are shorter: fixed lifetime and a short idle timeout
  if (
    isAdmin(account) &&
    (now - new Date(row.created_at).getTime() > ADMIN_SESSION_HOURS * 3600_000 ||
      now - new Date(row.last_seen_at).getTime() > ADMIN_IDLE_MINUTES * 60_000)
  ) {
    await db()`delete from sessions where token_hash = ${hash}`;
    return null;
  }
  // Slide the idle window; write at most once a minute
  let lastSeen = new Date(row.last_seen_at).getTime();
  if (now - lastSeen > 60_000) {
    await db()`update sessions set last_seen_at = now() where token_hash = ${hash}`;
    lastSeen = now;
  }
  account.sessionEndsAt = new Date(
    sessionEnd({ expiresAt: new Date(row.expires_at).getTime(), createdAt: new Date(row.created_at).getTime(), lastSeenAt: lastSeen }, isAdmin(account)),
  );
  return account;
}

/**
 * Step-up for sensitive admin actions: the admin must have signed in within the
 * last few minutes. Otherwise they are sent to sign in again and returned to `returnTo`.
 */
export function needsStepUp(a: Account): boolean {
  return Date.now() > stepUpEnd(a.authenticatedAt.getTime());
}

/** When step-up lapses for this session (#177). */
export const stepUpEndsAt = (a: Account) => new Date(stepUpEnd(a.authenticatedAt.getTime()));

export function requireRecentSignIn(a: Account, returnTo: string) {
  if (needsStepUp(a)) redirect(`/signin?reauth=1&next=${encodeURIComponent(returnTo)}`);
}

/** For pages: send signed-out visitors to /signin and back here afterwards. */
export async function requireAccount(returnTo: string): Promise<Account> {
  const a = await currentAccount();
  if (!a) redirect(`/signin?next=${encodeURIComponent(returnTo)}`);
  return a;
}

/**
 * Admin switch user: keep the admin's own session aside and sign in as
 * `targetId` for a few hours. Callers must check that `admin` is an admin.
 */
export async function startImpersonation(admin: Account, targetId: string) {
  const jar = await cookies();
  const adminToken = jar.get(COOKIE)?.value;
  if (!adminToken || admin.impersonatedBy) throw new Error('Switch back to your own account first');
  const token = await newSession(targetId, SWITCH_HOURS, admin.id);
  jar.set(ADMIN_COOKIE, adminToken, cookieOptions(SESSION_DAYS * 24 * 3600));
  jar.set(COOKIE, token, cookieOptions(SWITCH_HOURS * 3600));
}

/** End a switch-user session and restore the admin's own session. */
export async function stopImpersonation(): Promise<boolean> {
  const jar = await cookies();
  const adminToken = jar.get(ADMIN_COOKIE)?.value;
  if (!adminToken) return false;
  const token = jar.get(COOKIE)?.value;
  if (token) await db()`delete from sessions where token_hash = ${sha256(token)} and impersonated_by is not null`;
  jar.set(COOKIE, adminToken, cookieOptions(SESSION_DAYS * 24 * 3600));
  jar.delete(ADMIN_COOKIE);
  return true;
}

export async function destroySession() {
  const jar = await cookies();
  for (const name of [COOKIE, ADMIN_COOKIE]) {
    const token = jar.get(name)?.value;
    if (token) await db()`delete from sessions where token_hash = ${sha256(token)}`;
    jar.delete(name);
  }
}

/**
 * Admin rights belong to the signed-in admin, never to an account they are viewing as.
 * They come from a verified identity (provider-verified or email link) whose email is
 * in ADMIN_EMAILS (accounts.email alone is not trusted), or from an admin grant on the
 * Staff page for an account that has signed in with a verified identity.
 */
export function isAdmin(a: Account | null): boolean {
  if (!a || a.impersonatedBy) return false;
  return isPermanentAdmin(a) || (a.grantedAdmin && a.verifiedEmails.length > 0);
}

/** Admin through ADMIN_EMAILS on Netlify; cannot be changed from the site. */
export function isPermanentAdmin(a: Pick<Account, 'verifiedEmails'>): boolean {
  const admins = adminEmails();
  return a.verifiedEmails.some((e) => admins.includes(e));
}

/** Only allow same-site relative return paths; the home page when none is given (#78). */
export { safeNext } from '@/lib/signin-next';
