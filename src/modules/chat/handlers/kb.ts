import 'server-only';
import { after } from 'next/server';
import { chatHost, chatSettings, clientIp, db, logEvent, rateLimitCheck, sameOrigin, sendEmail, siteKey, siteUrl } from '../host';
import { MAX_QUERY } from '../core';
import { ask } from '../answers';
import { ASK_RETENTION_MONTHS, KB_PUBLIC_KEYS, isVersion, parseAsk } from '../kb-core';
import { kbError, kbJson, kbLimited, preflightKb } from '../kb-api';
import { bundleEnvelope, changesEnvelope, currentVersion, listVersions, syncReleases } from '../kb-store';

// Knowledge base API handlers, /api/kb/v1 (#98). The host's app routes re-export these. See docs/kb-api.md.
export { preflightKb as kbOptions };
export const SUPPORT_SCOPE = 'support:ask';

/** GET versions: newest first, and the one the site serves now. */
export async function kbVersionsGet(req: Request) {
  const limited = await kbLimited(req, 'versions');
  if (limited) return limited;
  const [versions, current] = await Promise.all([listVersions(), currentVersion()]);
  return kbJson(
    {
      current,
      versions: versions.map((v) => ({ version: v.version, published_at: v.published_at, commit: v.commit_sha, sha256: v.sha256, kid: v.kid })),
    },
    200,
    { 'cache-control': 'public, max-age=60' },
  );
}

/** GET bundle/<version>: public entries, signed (emruz-kb-signed/1). "current" is the version served now. */
export async function kbBundleGet(req: Request, { params }: { params: Promise<{ version: string }> }) {
  const limited = await kbLimited(req, 'bundle', 30);
  if (limited) return limited;
  const { version: asked } = await params;
  const version = asked === 'current' ? await currentVersion() : asked;
  if (!version || !isVersion(version)) return kbError(404, 'not_found', 'No such knowledge base version.');
  const env = await bundleEnvelope(version);
  if (!env) return kbError(404, 'not_found', 'No such knowledge base version.');
  const etag = `"${version}-${env.signature.slice(0, 16)}"`;
  const cache = asked === 'current' ? 'public, max-age=60' : 'public, max-age=86400, immutable';
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { etag, 'cache-control': cache } });
  return kbJson(env, 200, { etag, 'cache-control': cache, 'x-kb-version': version });
}

/** GET changes?since=<version>&to=<version>: what changed, signed. */
export async function kbChangesGet(req: Request) {
  const limited = await kbLimited(req, 'changes', 30);
  if (limited) return limited;
  const u = new URL(req.url);
  const since = u.searchParams.get('since');
  const to = u.searchParams.get('to') ?? (await currentVersion());
  if (!isVersion(since) || !to || !isVersion(to)) return kbError(400, 'invalid_request', 'Give since (and optionally to) as knowledge base versions.');
  if (since === to) return kbJson({ unchanged: true, version: to }, 200, { 'cache-control': 'public, max-age=60' });
  const env = await changesEnvelope(since, to);
  if (!env) return kbError(404, 'not_found', 'One of those versions is not known here. Fetch the full bundle instead.');
  return kbJson(env, 200, { 'cache-control': 'public, max-age=300' });
}

/** GET keys: the public keys that sign bundles. Apps pin these in their builds; this is for checking. */
export function kbKeysGet() {
  return kbJson(
    { keys: Object.entries(KB_PUBLIC_KEYS).map(([kid, key]) => ({ kid, alg: 'Ed25519', public_key: key, encoding: 'base64url raw 32 bytes' })) },
    200,
    { 'cache-control': 'public, max-age=3600' },
  );
}

/** GET search?q=: public website entries, as a visitor who is not signed in sees them. */
export async function kbSearchGet(req: Request) {
  const limited = await kbLimited(req, 'search', 30);
  if (limited) return limited;
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim();
  if (!q || q.length > MAX_QUERY) return kbError(400, 'invalid_request', `Give q, up to ${MAX_QUERY} characters.`);
  after(() => syncReleases());
  const version = await currentVersion();
  const r = await ask(q, { audiences: ['public'], signedIn: false, version });
  const a = r.answer;
  return kbJson({
    version,
    answer:
      a.kind === 'faq'
        ? { kind: 'entry', key: a.key, question: a.question, html: a.html, source: a.href, confidence: a.confidence }
        : a.kind === 'page'
          ? { kind: 'page', path: a.path, title: a.title, snippet: a.snippet, confidence: a.confidence }
          : { kind: 'none', confidence: a.confidence },
    related: r.related,
  });
}

// ---------- Ask Emruz ----------

const MAX_BODY = 16_384;

function unauthorized(error?: string) {
  const prm = chatHost().appTokenMetadataUrl;
  return kbError(401, 'unauthorized', 'Sign in to Emruz to ask support.', {
    'www-authenticate': `Bearer ${prm ? `resource_metadata="${prm}", ` : ''}scope="${SUPPORT_SCOPE}"${error ? `, error="${error}"` : ''}`,
  });
}

async function asker(req: Request): Promise<{ accountId: string; clientId: string | null; via: 'token' | 'session' } | Response> {
  const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '')?.[1];
  if (bearer) {
    const r = await chatHost().verifyAppToken(bearer, SUPPORT_SCOPE);
    if (r === 'invalid') return unauthorized('invalid_token');
    if (r === 'insufficient_scope') {
      return kbError(403, 'insufficient_scope', `This token can't ask support. Sign in again and approve ${SUPPORT_SCOPE}.`, {
        'www-authenticate': `Bearer scope="${SUPPORT_SCOPE}", error="insufficient_scope"`,
      });
    }
    return { accountId: r.accountId, clientId: r.clientId, via: 'token' };
  }
  // Website: the host's session cookie, same-origin only (null while viewing the site as someone)
  if (!sameOrigin(req)) return unauthorized();
  const v = await chatHost().visitor();
  if (!v.accountId) return unauthorized();
  return { accountId: v.accountId, clientId: null, via: 'session' };
}

/** POST ask: a support question the user chose to send, with only what they approved. */
export async function kbAskPost(req: Request) {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return kbError(413, 'too_large', 'The request is too large.');
  try {
    const ipLimit = await rateLimitCheck(`kb:ask:ip:${clientIp(req)}`, 20, 3600);
    if (!ipLimit.ok) return kbError(429, 'rate_limited', 'Too many requests. Try again later.', { 'retry-after': String(ipLimit.retryAfter) });
    const caller = await asker(req);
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
    const email = await chatHost().accountEmail(caller.accountId);
    if (!email) return unauthorized('invalid_token');
    const sql = db();
    const [row] = await sql<{ id: string; created_at: Date }[]>`
      insert into ask_emruz (site, account_id, app, app_version, kb_version, question, details, client_id)
      values (${siteKey()}, ${caller.accountId}, ${r.ask.app}, ${r.ask.appVersion}, ${r.ask.kbVersion}, ${r.ask.question}, ${sql.json(r.ask.details)}, ${caller.clientId})
      returning id, created_at`;
    await logEvent('ask_emruz_received', { app: r.ask.app }, { accountId: caller.accountId });
    try {
      const to = (await chatSettings()).supportTo;
      await sendEmail(
        to,
        `Ask Emruz from ${r.ask.app}${r.ask.appVersion ? ` ${r.ask.appVersion}` : ''}`,
        `${email} asked:\n\n${r.ask.question}\n\n` +
          (Object.keys(r.ask.details).length ? `Details they approved:\n${Object.entries(r.ask.details).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n\n` : '') +
          `Knowledge base: ${r.ask.kbVersion ?? '-'}\nReply to this email to answer them.\n${siteUrl()}/admin/ask`,
        { replyTo: email },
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
