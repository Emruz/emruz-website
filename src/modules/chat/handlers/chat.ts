import 'server-only';
import { after } from 'next/server';
import { clientIp, rateLimit, rateLimitCheck, sameOrigin } from '../host';
import { MAX_QUERY, parseChatEvent, parseLead } from '../core';
import { ask, chatVersion, faqByKey, featuredQuestions } from '../answers';
import { syncReleases } from '../kb-store';
import { chatSessionId, logOffered, logQuestion, recordChatEvent } from '../log';
import { fileLead, confirmLead } from '../leads';
import { refreshPageIndex } from '../pages';
import { requestContext, type RequestContext } from '../sites';

// Chat API handlers (#93 to #96, #99). The host's app routes re-export these.
const NO_STORE = { 'cache-control': 'no-store' };
const MAX_BODY = 16_384;
const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;

const tooLarge = (req: Request) => Number(req.headers.get('content-length') ?? 0) > MAX_BODY;
const forbidden = (body: Record<string, unknown> = { ok: false }) => Response.json(body, { status: 403, headers: NO_STORE });

/** Same origin (the widget runs on the host, or in its iframe), and a known site. */
async function context(req: Request): Promise<RequestContext | Response> {
  if (!sameOrigin(req)) return forbidden({ error: 'forbidden' });
  return (await requestContext(req)) ?? forbidden({ error: 'unknown_site' });
}

/** The browser's chat ID: the host site's own visitors only (an iframe on another site has no first-party cookies). */
const sessionOf = (ctx: RequestContext) => (ctx.embedded ? Promise.resolve(null) : chatSessionId());

async function limited(req: Request): Promise<Response | null> {
  const ip = clientIp(req);
  for (const [key, limit, window] of [[`chat:min:${ip}`, 20, 60], [`chat:day:${ip}`, 300, 86_400]] as const) {
    const r = await rateLimitCheck(key, limit, window);
    if (!r.ok) {
      return Response.json({ error: 'rate_limited' }, { status: 429, headers: { ...NO_STORE, 'retry-after': String(r.retryAfter) } });
    }
  }
  return null;
}

async function jsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

/** GET /api/chat: starting questions. */
export async function chatGet(req: Request) {
  try {
    const ctx = await context(req);
    if (ctx instanceof Response) return ctx;
    after(() => syncReleases());
    return Response.json({ suggestions: await featuredQuestions(ctx.audiences, await chatVersion()) }, { headers: NO_STORE });
  } catch (e) {
    console.error('chat suggestions failed', e);
    return Response.json({ suggestions: [] }, { headers: NO_STORE });
  }
}

/** POST /api/chat: an answer, logged (#94) with the log ID for ratings and clicks. */
export async function chatPost(req: Request) {
  // Chat requests are small; refuse large bodies before parsing (#97 security pass)
  if (tooLarge(req)) return Response.json({ ok: false }, { status: 413, headers: NO_STORE });
  if (!sameOrigin(req)) return forbidden({ error: 'forbidden' });
  const body = await jsonBody(req);
  if (!body) return Response.json({ error: 'invalid' }, { status: 400, headers: NO_STORE });
  const q = typeof body.q === 'string' ? body.q.trim() : '';
  const key = typeof body.key === 'string' && KEY.test(body.key) ? body.key : null;
  if (!q || q.length > MAX_QUERY) return Response.json({ error: 'invalid' }, { status: 400, headers: NO_STORE });

  try {
    const ctx = await context(req);
    if (ctx instanceof Response) return ctx;
    const blocked = await limited(req);
    if (blocked) return blocked;
    after(() => Promise.all([refreshPageIndex(), syncReleases()]));
    const version = await chatVersion();
    const who = { audiences: ctx.audiences, signedIn: ctx.signedIn, version };
    const reply = (key && (await faqByKey(key, who))) || (await ask(q, who));
    let log: string | null = null;
    try {
      log = await logQuestion({ question: q, reply, accountId: ctx.accountId, sessionId: await sessionOf(ctx), kbVersion: version, site: ctx.site.key });
      if (reply.answer.kind === 'faq') await logOffered(log, reply.answer.actions.map((a) => a.id));
    } catch (e) {
      // An answer is still worth giving when the log write fails
      console.error('chat log failed', e);
    }
    return Response.json({ ...reply, log }, { headers: NO_STORE });
  } catch (e) {
    console.error('chat answer failed', e);
    return Response.json({ error: 'failed' }, { status: 500, headers: NO_STORE });
  }
}

/** POST /api/chat/event: a rating, a click on a link in an answer, or an accepted action (#94). */
export async function chatEventPost(req: Request) {
  if (tooLarge(req)) return Response.json({ ok: false }, { status: 413, headers: NO_STORE });
  if (!sameOrigin(req)) return forbidden();
  const event = parseChatEvent(await jsonBody(req));
  if (!event) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  try {
    if (!(await rateLimit(`chat-event:${clientIp(req)}`, 60, 60))) return Response.json({ ok: false }, { status: 429, headers: NO_STORE });
    const ok = await recordChatEvent(event);
    return Response.json({ ok }, { status: ok ? 200 : 404, headers: NO_STORE });
  } catch (e) {
    console.error('chat event failed', e);
    return Response.json({ ok: false }, { status: 500, headers: NO_STORE });
  }
}

/** POST /api/chat/lead: leave your details, or ask for a call (#96). Confirmed by an emailed link. */
export async function chatLeadPost(req: Request) {
  if (tooLarge(req)) return Response.json({ ok: false }, { status: 413, headers: NO_STORE });
  if (!sameOrigin(req)) return forbidden();
  const body = await jsonBody(req);
  if (!body) return Response.json({ ok: false, error: 'Something went wrong. Try again.' }, { status: 400, headers: NO_STORE });
  // Spam trap: pretend success so bots move on
  if (typeof body.website === 'string' && body.website.trim()) return Response.json({ ok: true }, { headers: NO_STORE });
  const r = parseLead(body);
  if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 400, headers: NO_STORE });
  try {
    const ctx = await requestContext(req);
    if (!ctx) return forbidden();
    const out = await fileLead(r.lead, clientIp(req), { accountId: ctx.accountId, sessionId: await sessionOf(ctx) }, ctx.site);
    if (out === 'limit') {
      return Response.json({ ok: false, error: 'Too many requests. Try again later, or use the contact page.' }, { status: 429, headers: NO_STORE });
    }
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (e) {
    console.error('chat lead failed', e);
    return Response.json({ ok: false, error: 'Something went wrong. Try again, or use the contact page.' }, { status: 500, headers: NO_STORE });
  }
}

/** The emailed confirm link's form (a server action on the host). */
export async function confirmChatLeadToken(token: string): Promise<{ kind: 'lead' | 'call' } | null> {
  try {
    return await confirmLead(token);
  } catch (e) {
    console.error('chat lead confirm failed', e);
    return null;
  }
}
