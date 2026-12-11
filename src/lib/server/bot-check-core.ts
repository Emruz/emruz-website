// Bot check for public forms that send email (#149): a small proof of work, signed by the
// server, plus a minimum fill time. Same scheme as ALTCHA (find n where sha256(salt + n)
// equals the challenge), written here so nothing loads from another domain and no CSP
// change is needed. Pure functions; tests load this file directly.
import 'server-only';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** Highest number the browser may have to try. About 25,000 SHA-256 hashes on average. */
export const MAX_NUMBER = 50_000;
/** A form posted sooner than this after the challenge was issued is treated as a bot. */
export const MIN_FILL_MS = 2_000;
/** Challenges older than this are refused; the form fetches a new one on submit. */
export const MAX_AGE_MS = 30 * 60_000;

export interface Challenge {
  salt: string;
  challenge: string;
  max: number;
  signature: string;
}

export interface Solution {
  salt: string;
  challenge: string;
  number: number;
  signature: string;
}

/** Why a check failed (#158). The first five come from verifySolution; replay and honeypot from passesBotCheck. */
export const BOT_FAIL_REASONS = ['missing', 'signature', 'answer', 'too-fast', 'expired', 'replay', 'honeypot'] as const;
export type BotFailReason = (typeof BOT_FAIL_REASONS)[number];
/** The public forms that use the check, recorded with each failure so a broken form shows up. */
export type BotCheckForm = 'signin' | 'newsletter' | 'waitlist' | 'contact' | 'privacy' | 'chat-lead';
/** Failures logged per reason per hour. Past this one more is logged with capped: true, then none until the hour is up. */
export const BOT_FAIL_LOG_PER_HOUR = 20;

export type BotVerdict = { ok: true; challenge: string } | { ok: false; reason: Exclude<BotFailReason, 'replay' | 'honeypot'> };

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const sign = (secret: string, challenge: string) => createHmac('sha256', secret).update(`bot-check:${challenge}`).digest('hex');

export function makeChallenge(secret: string, now = Date.now(), max = MAX_NUMBER): Challenge {
  const salt = `${randomBytes(12).toString('hex')}?t=${now}`;
  const challenge = sha256(salt + randomInt(0, max + 1));
  return { salt, challenge, max, signature: sign(secret, challenge) };
}

/** Parse the JSON the form posts in its bot_check field. */
export function parseSolution(raw: unknown): Solution | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const { salt, challenge, number, signature } = v;
    if (typeof salt !== 'string' || typeof challenge !== 'string' || typeof signature !== 'string') return null;
    if (!Number.isInteger(number) || (number as number) < 0) return null;
    return { salt, challenge, number: number as number, signature };
  } catch {
    return null;
  }
}

export function verifySolution(secret: string, s: Solution | null, now = Date.now()): BotVerdict {
  if (!s) return { ok: false, reason: 'missing' };
  const want = Buffer.from(sign(secret, s.challenge));
  const got = Buffer.from(s.signature);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, reason: 'signature' };
  if (s.number > MAX_NUMBER || sha256(s.salt + s.number) !== s.challenge) return { ok: false, reason: 'answer' };
  const t = Number(/\?t=(\d+)$/.exec(s.salt)?.[1]);
  if (!Number.isFinite(t) || now - t > MAX_AGE_MS) return { ok: false, reason: 'expired' };
  if (now - t < MIN_FILL_MS) return { ok: false, reason: 'too-fast' };
  return { ok: true, challenge: s.challenge };
}
