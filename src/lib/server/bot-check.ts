import 'server-only';
import { createHmac } from 'node:crypto';
import { IS_PROD } from './config';
import { db, logEvent } from './db';
import { BOT_FAIL_LOG_PER_HOUR, makeChallenge, parseSolution, verifySolution, type BotCheckForm, type BotFailReason, type Challenge } from './bot-check-core';

/** Derived from LINK_SIGNING_SECRET so no new environment variable is needed (#149). */
function secret(): string {
  const s = process.env.LINK_SIGNING_SECRET;
  if (!s || s.length < 32) {
    if (IS_PROD) throw new Error('LINK_SIGNING_SECRET is not set (32 characters or more)');
    return 'dev-only-bot-check-secret-not-for-production';
  }
  return createHmac('sha256', s).update('bot-check-key').digest('hex');
}

export const newChallenge = (): Challenge => makeChallenge(secret());

/**
 * Logs why a check failed (#158), without the address or the answer, so a flood or a broken form
 * shows up on /admin/email. A per-reason hourly counter in rate_limits caps the events, so a flood
 * can't fill the log; it doesn't use rateLimit, which would raise an alert. Never throws: the form
 * still gets its normal answer if logging fails.
 */
const seen = new Map<BotFailReason, { hour: number; n: number }>();

async function logFailure(reason: BotFailReason, form: BotCheckForm): Promise<void> {
  // Per instance, so a flood past the cap costs no database writes at all (a failed check used to cost none)
  const hour = Math.floor(Date.now() / 3_600_000);
  const local = seen.get(reason);
  const n = local?.hour === hour ? local.n + 1 : 1;
  seen.set(reason, { hour, n });
  if (n > BOT_FAIL_LOG_PER_HOUR + 1) return;
  try {
    const [row] = await db()<{ count: number }[]>`insert into rate_limits (key, window_start, count) values (${`bot-fail:${reason}`}, now(), 1)
      on conflict (key) do update set
        count = case when rate_limits.window_start < now() - interval '1 hour' then 1 else rate_limits.count + 1 end,
        window_start = case when rate_limits.window_start < now() - interval '1 hour' then now() else rate_limits.window_start end
      returning count`;
    const count = row?.count ?? 1;
    if (count > BOT_FAIL_LOG_PER_HOUR + 1) return;
    await logEvent('bot_check_failed', count > BOT_FAIL_LOG_PER_HOUR ? { reason, form, capped: true } : { reason, form });
  } catch (e) {
    console.warn('bot check: could not log a failure', e instanceof Error ? e.message : String(e));
  }
}

/**
 * True when a public form looks human: the hidden website field is empty and the bot_check
 * field holds a fresh, solved challenge that hasn't been used before. A failed check should
 * get the normal "check your email" answer and send nothing, so bots learn nothing. The
 * reason for a failure is logged (#158); name the form so a broken one shows up.
 */
export async function passesBotCheck(form: { get(name: string): unknown }, source: BotCheckForm): Promise<boolean> {
  if (String(form.get('website') ?? '')) return fail('honeypot', source);
  const verdict = verifySolution(secret(), parseSolution(form.get('bot_check')));
  if (!verdict.ok) return fail(verdict.reason, source);
  // One use per challenge, so a solved one can't be replayed. A plain insert, not rateLimit, so a
  // double click doesn't raise a rate-limit alert (#149 review). Rows go with the rate_limits purge.
  const rows = await db()`insert into rate_limits (key, window_start, count) values (${`bot-check:${verdict.challenge}`}, now(), 1)
    on conflict (key) do nothing returning key`;
  return rows.length === 1 || fail('replay', source);
}

async function fail(reason: BotFailReason, source: BotCheckForm): Promise<false> {
  await logFailure(reason, source);
  return false;
}
