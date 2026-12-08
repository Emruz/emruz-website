import 'server-only';
import { createHmac } from 'node:crypto';
import { IS_PROD } from './config';
import { db } from './db';
import { makeChallenge, parseSolution, verifySolution, type Challenge } from './bot-check-core';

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
 * True when a public form looks human: the hidden website field is empty and the bot_check
 * field holds a fresh, solved challenge that hasn't been used before. A failed check should
 * get the normal "check your email" answer and send nothing, so bots learn nothing.
 */
export async function passesBotCheck(form: { get(name: string): unknown }): Promise<boolean> {
  if (String(form.get('website') ?? '')) return false;
  const verdict = verifySolution(secret(), parseSolution(form.get('bot_check')));
  if (!verdict.ok) return false;
  // One use per challenge, so a solved one can't be replayed. A plain insert, not rateLimit, so a
  // double click doesn't raise a rate-limit alert (#149 review). Rows go with the rate_limits purge.
  const rows = await db()`insert into rate_limits (key, window_start, count) values (${`bot-check:${verdict.challenge}`}, now(), 1)
    on conflict (key) do nothing returning key`;
  return rows.length === 1;
}
