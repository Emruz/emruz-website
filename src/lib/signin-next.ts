// Where sign-in returns to (#78). Pure, so client components and tests can use it.

// Any control character, whitespace or backslash: browsers and new URL() strip or rewrite them,
// so "/\t/evil.example" would become "//evil.example" (#160)
const UNSAFE = /[\x00-\x20\x7F\\]|\s/;
const BASE = 'https://same-site.invalid';

/** Only same-site relative paths, returned as path, query and hash; anything else goes to the home page. */
export function safeNext(next: unknown, fallback = '/'): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || UNSAFE.test(next)) return fallback;
  try {
    const u = new URL(next, BASE);
    // Dot segments resolve after the raw check: "/..//evil.example" parses to pathname "//evil.example"
    if (u.origin !== BASE || u.pathname.startsWith('//')) return fallback;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return fallback;
  }
}

/** Sign-in link that brings the user back to the page they are on, home included. */
export function signInHref(pathname: string | null | undefined): string {
  const here = safeNext(pathname, '');
  // From the sign-in pages themselves there is nothing to return to
  if (!here || here === '/signin' || here.startsWith('/signin/') || here.startsWith('/auth/')) return '/signin';
  return `/signin?next=${encodeURIComponent(here)}`;
}
