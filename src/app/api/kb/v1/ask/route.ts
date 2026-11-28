import { sameOrigin } from '@/lib/server/api';
import { SITE_URL } from '@/lib/server/config';
import { db, logEvent, rateLimitCheck } from '@/lib/server/db';
import { sendEmail } from '@/lib/server/email';
import { ASK_RETENTION_MONTHS, parseAsk } from '@/lib/server/kb/core';
import { kbError, kbJson, preflightKb } from '@/lib/server/kb/api';
import { SUPPORT_SCOPE, grantActive, hasScope, verifyAccessToken } from '@/lib/server/kits/oauth-core';
import { serverConfig, signingKeys } from '@/lib/server/kits/server';
import { oauthStore } from '@/lib/server/kits/store';
import { currentAccount } from '@/lib/server/session';
import { siteSettings } from '@/lib/server/settings';
import { clientIp } from '@/lib/server/api';

/**
 * Ask Emruz (#98): a support question the user chose to send, with only what they approved.
 * Signed in with an Emruz account: from Motiv or Motiv Brain with an OAuth token that has the
 * support:ask scope, or from the website with the normal session. See docs/kb-api.md.
 */
const MAX_BODY = 16_384;
const PRM = `${SITE_URL}/.well-known/oauth-protected-resource/api/mcp`;

const unauthorized = (error?: string) =>
  kbError(401, 'unauthorized', 'Sign in to Emruz to ask support.', {
    'www-authenticate': `Bearer resource_metadata="${PRM}", scope="${SUPPORT_SCOPE}"${error ? `, error="${error}"` : ''}`,
  });

async function who(req: Request): Promise<{ accountId: string; clientId: string | null; via: 'token' | 'session' } | Response> {
  const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '')?.[1];
  if (bearer) {
    const claims = await verifyAccessToken(signingKeys(), serverConfig, bearer, Date.now());
    if (!claims) return unauthorized('invalid_token');
    if (!hasScope(claims.scope, SUPPORT_SCOPE)) return kbError(403, 'insufficient_scope', `This token can't ask support. Sign in again and approve ${SUPPORT_SCOPE}.`, {
      'www-authenticate': `Bearer scope="${SUPPORT_SCOPE}", error="insufficient_scope"`,
    });
    if (!(await grantActive(oauthStore, claims))) return unauthorized('invalid_token');
    return { accountId: claims.sub, clientId: claims.client_id, via: 'token' };
  }
  // Website: the session cookie, same-origin only
  if (!sameOrigin(req)) return unauthorized();
  const a = await currentAccount();
  if (!a || a.impersonatedBy) return unauthorized();
  return { accountId: a.id, clientId: null, via: 'session' };
}

export async function POST(req: Request) {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return kbError(413, 'too_large', 'The request is too large.');
  try {
    const ipLimit = await rateLimitCheck(`kb:ask:ip:${clientIp(req)}`, 20, 3600);
    if (!ipLimit.ok) return kbError(429, 'rate_limited', 'Too many requests. Try again later.', { 'retry-after': String(ipLimit.retryAfter) });
    const caller = await who(req);
    if (caller instanceof Response) return caller;
    let body: unknown;
    try {
      const raw = await req.text();
      if (raw.length > MAX_BODY) return kbError(413, 'too_large', 'The request is too large.');
      body = JSON.parse(raw);
    } catch {
      return kbError(400, 'invalid_request', 'Expected a JSON body.');
    }
    const r = parseAsk(body);
    if (!r.ok) return kbError(400, 'invalid_request', r.error);
    if (caller.via === 'session' && r.ask.app !== 'website') return kbError(400, 'invalid_request', 'Apps must send a token, not a website session.');
    if (caller.via === 'token' && r.ask.app === 'website') return kbError(400, 'invalid_request', 'app must be motiv or motiv-brain.');
    for (const [key, limit, window] of [[`kb:ask:acct:${caller.accountId}`, 5, 3600], [`kb:ask:acct-day:${caller.accountId}`, 20, 86_400]] as const) {
      const l = await rateLimitCheck(key, limit, window);
      if (!l.ok) return kbError(429, 'rate_limited', 'You have sent a lot of questions. Try again later.', { 'retry-after': String(l.retryAfter) });
    }
    const sql = db();
    const [acct] = await sql<{ email: string }[]>`select email from accounts where id = ${caller.accountId} and deleted_at is null`;
    if (!acct) return unauthorized('invalid_token');
    const [row] = await sql<{ id: string; created_at: Date }[]>`
      insert into ask_emruz (account_id, app, app_version, kb_version, question, details, client_id)
      values (${caller.accountId}, ${r.ask.app}, ${r.ask.appVersion}, ${r.ask.kbVersion}, ${r.ask.question}, ${sql.json(r.ask.details)}, ${caller.clientId})
      returning id, created_at`;
    await logEvent('ask_emruz_received', { app: r.ask.app }, { accountId: caller.accountId });
    try {
      const to = (await siteSettings()).supportTo;
      await sendEmail(
        to,
        `Ask Emruz from ${r.ask.app}${r.ask.appVersion ? ` ${r.ask.appVersion}` : ''}`,
        `${acct.email} asked:\n\n${r.ask.question}\n\n` +
          (Object.keys(r.ask.details).length ? `Details they approved:\n${Object.entries(r.ask.details).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n\n` : '') +
          `Knowledge base: ${r.ask.kbVersion ?? '-'}\nReply to this email to answer them.\n${SITE_URL}/admin/ask`,
        { replyTo: acct.email },
      );
    } catch (e) {
      // Stored, so it shows on /admin/ask
      console.error('ask emruz email failed', e);
    }
    return kbJson({ id: row.id, received_at: row.created_at, retention_months: ASK_RETENTION_MONTHS }, 201);
  } catch (e) {
    console.error('ask emruz failed', e);
    return kbError(500, 'failed', 'Something went wrong. Try again later.');
  }
}

export const OPTIONS = preflightKb;
