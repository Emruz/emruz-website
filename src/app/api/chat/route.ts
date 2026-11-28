import { after } from 'next/server';
import { clientIp, sameOrigin } from '@/lib/server/api';
import { rateLimitCheck } from '@/lib/server/db';
import { MAX_QUERY } from '@/lib/server/chat/core';
import { ask, chatAudiences, chatVersion, chatVisitor, faqByKey, featuredQuestions } from '@/lib/server/chat/faq';
import { syncReleases } from '@/lib/server/kb/store';
import { chatSessionId, logOffered, logQuestion } from '@/lib/server/chat/log';
import { refreshPageIndex } from '@/lib/server/chat/pages';

// Chat bot (#93): starting questions (GET) and answers (POST), from the knowledge base (#98) and page text.
// Each answer is logged (#94); the log ID comes back so the widget can send ratings and clicks.
const NO_STORE = { 'cache-control': 'no-store' };
const MAX_BODY = 16_384;
const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;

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

export async function GET(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: 'forbidden' }, { status: 403, headers: NO_STORE });
  try {
    after(() => syncReleases());
    return Response.json({ suggestions: await featuredQuestions(await chatAudiences(), await chatVersion()) }, { headers: NO_STORE });
  } catch (e) {
    console.error('chat suggestions failed', e);
    return Response.json({ suggestions: [] }, { headers: NO_STORE });
  }
}

export async function POST(req: Request) {
  // Chat requests are small; refuse large bodies before parsing (#97 security pass)
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return Response.json({ ok: false }, { status: 413, headers: NO_STORE });
  if (!sameOrigin(req)) return Response.json({ error: 'forbidden' }, { status: 403, headers: NO_STORE });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
    if (!body || typeof body !== 'object') throw new Error();
  } catch {
    return Response.json({ error: 'invalid' }, { status: 400, headers: NO_STORE });
  }
  const q = typeof body.q === 'string' ? body.q.trim() : '';
  const key = typeof body.key === 'string' && KEY.test(body.key) ? body.key : null;
  if (!q || q.length > MAX_QUERY) return Response.json({ error: 'invalid' }, { status: 400, headers: NO_STORE });

  try {
    const blocked = await limited(req);
    if (blocked) return blocked;
    after(() => Promise.all([refreshPageIndex(), syncReleases()]));
    const { accountId, audiences } = await chatVisitor();
    const version = await chatVersion();
    const who = { audiences, signedIn: !!accountId || audiences.includes('customer'), version };
    const reply = (key && (await faqByKey(key, who))) || (await ask(q, who));
    let log: string | null = null;
    try {
      log = await logQuestion({ question: q, reply, accountId, sessionId: await chatSessionId(), kbVersion: version });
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
