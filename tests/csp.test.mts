// CSP: dev tools overlay styles load in development, production stays strict (#136).
// Run: node --conditions=react-server --experimental-strip-types tests/csp.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCsp } from '../src/lib/csp.ts';

const nonce = 'dGVzdC1ub25jZQ==';
const directive = (csp: string, name: string) => csp.split('; ').find((d) => d.split(' ')[0] === name);

// ---------- Production ----------
for (const embed of [false, true]) {
  const prod = buildCsp({ nonce, isDev: false, embed });
  assert.equal(directive(prod, 'style-src'), `style-src 'self' 'nonce-${nonce}'`, 'production style-src keeps the nonce');
  assert.doesNotMatch(directive(prod, 'style-src')!, /unsafe-inline/, 'no unsafe-inline in production style-src');
  assert.equal(directive(prod, 'script-src'), `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`, 'no unsafe-eval in production');
  assert.equal(directive(prod, 'connect-src'), `connect-src 'self'`);
  assert.ok(prod.includes('upgrade-insecure-requests'));
  assert.equal(directive(prod, 'frame-ancestors'), embed ? 'frame-ancestors *' : `frame-ancestors 'none'`);
}

// Production header is unchanged from before #136
assert.equal(
  buildCsp({ nonce, isDev: false, embed: false }),
  [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    `style-src-attr 'unsafe-inline'`,
    `img-src 'self' blob: data:`,
    `font-src 'self'`,
    `connect-src 'self'`,
    `frame-src 'none'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self' https://checkout.stripe.com https://billing.stripe.com`,
    `frame-ancestors 'none'`,
    'upgrade-insecure-requests',
  ].join('; '),
);

// ---------- Development ----------
const dev = buildCsp({ nonce, isDev: true, embed: false });
assert.equal(directive(dev, 'style-src'), `style-src 'self' 'unsafe-inline'`, 'dev overlay styles load (a nonce would cancel unsafe-inline)');
assert.match(directive(dev, 'script-src')!, new RegExp(`'nonce-${nonce}'`), 'Next still finds the nonce in script-src');
assert.ok(!dev.includes('upgrade-insecure-requests'));

// ---------- Wiring ----------
const proxy = readFileSync('src/proxy.ts', 'utf8');
assert.match(proxy, /const isDev = process\.env\.NODE_ENV === 'development';/, 'dev is decided by NODE_ENV only');
assert.match(proxy, /response\.headers\.set\('Content-Security-Policy', csp\)/);

console.log('csp: ok');
