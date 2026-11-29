import 'server-only';
import { cookies } from 'next/headers';
import { db, hasImprovementConsent, isProd, randomToken, siteKey } from './host';
import type { ChatReply } from './answers';
import { CHAT_SESSION_COOKIE, CHAT_SESSION_DAYS, EVENT_WINDOW_HOURS, type ChatEvent } from './core';

/**
 * Chat logs (#94): the question, how it was answered, rating, clicks and accepted actions.
 * Linked to the account when signed in, to the lead email once known (#96), and to a random
 * per-browser ID only with improvement consent. Purged after 13 months (purge-deleted).
 */

/** The browser's chat ID with improvement consent; without it, any old ID cookie is removed. */
export async function chatSessionId(): Promise<string | null> {
  const jar = await cookies();
  const existing = jar.get(CHAT_SESSION_COOKIE)?.value;
  if (!(await hasImprovementConsent())) {
    if (existing) jar.delete(CHAT_SESSION_COOKIE);
    return null;
  }
  const id = existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing) ? existing : randomToken(18);
  jar.set(CHAT_SESSION_COOKIE, id, {
    httpOnly: true,
    secure: isProd(),
    sameSite: 'lax',
    path: '/',
    maxAge: CHAT_SESSION_DAYS * 86_400,
  });
  return id;
}

export async function logQuestion(opts: {
  question: string;
  reply: ChatReply;
  accountId: string | null;
  sessionId: string | null;
  /** Knowledge base version that answered (#98). */
  kbVersion?: string | null;
  /** Site key (#99); the host site when left out. */
  site?: string;
  /** Organization, bot and knowledge base that answered (#100). */
  org?: string;
  bot?: string | null;
  kb?: string | null;
}): Promise<string> {
  const a = opts.reply.answer;
  const [row] = await db()<{ id: string }[]>`
    insert into chat_logs (site, org, bot, kb, question, answer_kind, faq_key, page_path, confidence, signed_in, account_id, session_id, kb_version)
    values (${opts.site ?? siteKey()}, ${opts.org ?? siteKey()}, ${opts.bot ?? null}, ${opts.kb ?? null}, ${opts.question.slice(0, 300)}, ${a.kind}, ${a.kind === 'faq' ? a.key : null}, ${a.kind === 'page' ? a.path : null},
      ${Math.min(1, Math.max(0, a.confidence))}, ${!!opts.accountId}, ${opts.accountId}, ${opts.sessionId}, ${opts.kbVersion ?? null})
    returning id`;
  return row.id;
}

/** Record a rating, click or action on a recent log row. False when the row is unknown or too old. */
export async function recordChatEvent(e: ChatEvent): Promise<boolean> {
  const sql = db();
  if (e.kind === 'rate') {
    const r = await sql`update chat_logs set rating = ${e.rating}, rated_at = now()
      where id = ${e.log} and at > now() - make_interval(hours => ${EVENT_WINDOW_HOURS})`;
    return r.count > 0;
  }
  const r = await sql`insert into chat_events (log_id, kind, target)
    select id, ${e.kind}, ${e.target} from chat_logs where id = ${e.log} and at > now() - make_interval(hours => ${EVENT_WINDOW_HOURS})`;
  return r.count > 0;
}

/** Log actions offered with an answer (#95). */
export async function logOffered(logId: string, actions: string[]) {
  if (!actions.length) return;
  await db()`insert into chat_events (log_id, kind, target)
    select ${logId}, 'action_offered', t from unnest(${actions}::text[]) t`;
}
