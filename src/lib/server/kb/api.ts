import 'server-only';
import { clientIp } from '../api';
import { rateLimitCheck } from '../db';

/**
 * Shared bits of the knowledge base API (#98): /api/kb/v1. Public reads need no sign-in and
 * use no cookies, so any origin may call them; Ask Emruz needs a bearer token or a session.
 */

export const KB_CORS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, if-none-match',
  'access-control-expose-headers': 'etag, retry-after, www-authenticate',
  'access-control-max-age': '86400',
};

export function kbJson(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...KB_CORS, ...extra },
  });
}

export const kbError = (status: number, error: string, message: string, extra: Record<string, string> = {}) => kbJson({ error, message }, status, extra);

/** Per-IP limit for public reads. Returns a 429 response when over. */
export async function kbLimited(req: Request, name: string, perMinute = 60): Promise<Response | null> {
  const r = await rateLimitCheck(`kb:${name}:${clientIp(req)}`, perMinute, 60);
  return r.ok ? null : kbError(429, 'rate_limited', 'Too many requests. Try again shortly.', { 'retry-after': String(r.retryAfter) });
}

export const preflightKb = () => new Response(null, { status: 204, headers: KB_CORS });
