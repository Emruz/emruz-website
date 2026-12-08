import { NextResponse, type NextRequest } from 'next/server';
import { buildCsp } from '@/lib/csp';

/**
 * Per-request nonce-based Content Security Policy (security finding E2).
 * Next.js reads the nonce from the request's CSP header and applies it to its
 * own scripts and inline styles. Pages must render dynamically for this to
 * work, which the root layout ensures with connection().
 */
/** The chat embed (#99): another site frames it. It stays blank until that site's origin is checked. */
export const EMBED_PATH = '/chat/embed';

export function proxy(request: NextRequest) {
  const embed = request.nextUrl.pathname === EMBED_PATH;
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const csp = buildCsp({ nonce, isDev, embed });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  // The root layout leaves out the site's header, footer and banners for the embed
  if (embed) requestHeaders.set('x-chat-embed', '1');
  else requestHeaders.delete('x-chat-embed');
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|robots.txt|sitemap.xml).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
