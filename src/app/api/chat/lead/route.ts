import { clientIp, sameOrigin } from '@/lib/server/api';
import { parseLead } from '@/lib/server/chat/core';
import { chatVisitor } from '@/lib/server/chat/faq';
import { fileLead } from '@/lib/server/chat/leads';
import { chatSessionId } from '@/lib/server/chat/log';

// Chat bot (#96): leave your details, or ask for a call. Confirmed by an emailed link.
const NO_STORE = { 'cache-control': 'no-store' };
const MAX_BODY = 16_384;

export async function POST(req: Request) {
  // Chat requests are small; refuse large bodies before parsing (#97 security pass)
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return Response.json({ ok: false }, { status: 413, headers: NO_STORE });
  if (!sameOrigin(req)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
    if (!body || typeof body !== 'object') throw new Error();
  } catch {
    return Response.json({ ok: false, error: 'Something went wrong. Try again.' }, { status: 400, headers: NO_STORE });
  }
  // Spam trap: pretend success so bots move on
  if (typeof body.website === 'string' && body.website.trim()) return Response.json({ ok: true }, { headers: NO_STORE });
  const r = parseLead(body);
  if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 400, headers: NO_STORE });
  try {
    const { accountId } = await chatVisitor();
    const out = await fileLead(r.lead, clientIp(req), { accountId, sessionId: await chatSessionId() });
    if (out === 'limit') {
      return Response.json({ ok: false, error: 'Too many requests. Try again later, or use the contact page.' }, { status: 429, headers: NO_STORE });
    }
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (e) {
    console.error('chat lead failed', e);
    return Response.json({ ok: false, error: 'Something went wrong. Try again, or use the contact page.' }, { status: 500, headers: NO_STORE });
  }
}
