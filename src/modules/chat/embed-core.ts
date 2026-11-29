// Embedded sites (#99): the visitor token another site signs. Pure apart from jose, so tests load it directly.
import { jwtVerify } from 'jose';
import type { Audience } from './core';

/** Audiences another site may give its visitors. Staff and admin are only ever the host's own. */
export const EMBED_AUDIENCES: readonly Audience[] = ['public', 'customer', 'partner'];
export const MAX_VISITOR_TOKEN = 2048;

/**
 * The audiences in a site's visitor token: an HS256 JWT signed with the site's visitor_key, aud
 * the site key, with iat and exp, at most a day old. Only customer and partner are taken from
 * it; public is always there. A missing, bad or expired token means a public visitor.
 */
export async function visitorAudiences(site: { key: string; visitor_key: string | null }, token: string | null, now = Date.now()): Promise<Audience[]> {
  const out: Audience[] = ['public'];
  if (!token || !site.visitor_key || token.length > MAX_VISITOR_TOKEN) return out;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(site.visitor_key), {
      algorithms: ['HS256'],
      audience: site.key,
      requiredClaims: ['exp', 'iat'],
      maxTokenAge: '1d',
      currentDate: new Date(now),
    });
    const asked = Array.isArray(payload.audiences) ? payload.audiences : [];
    for (const a of EMBED_AUDIENCES) if (a !== 'public' && asked.includes(a)) out.push(a);
  } catch {
    // Public
  }
  return out;
}
