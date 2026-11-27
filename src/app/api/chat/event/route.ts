import { clientIp, sameOrigin } from '@/lib/server/api';
import { rateLimit } from '@/lib/server/db';
import { parseChatEvent } from '@/lib/server/chat/core';
import { recordChatEvent } from '@/lib/server/chat/log';

// Chat bot (#94): a rating, a click on a link in an answer, or an accepted action.
const NO_STORE = { 'cache-control': 'no-store' };

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  let event;
  try {
    event = parseChatEvent(await req.json());
  } catch {
    event = null;
  }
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
