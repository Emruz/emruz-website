// Consent text (#182): the cookie banner, /privacy and /cookies describe only what improvement
// consent turns on today: the emruz_chat ID that links chat questions from one browser.
// Run: node --conditions=react-server --experimental-strip-types tests/consent-text.test.mts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const PHRASE = 'the questions you ask in the {ASSISTANT_NAME} chat from this browser';

const texts = {
  banner: flat(read('src/components/CookieBanner.tsx')),
  privacy: flat(read('src/app/privacy/page.tsx')),
  cookies: flat(read('src/app/cookies/page.tsx')),
};

// Each text names chat linking and makes no analytics or usage claim
for (const [name, s] of Object.entries(texts)) {
  assert.ok(s.includes(PHRASE), `${name} names chat linking`);
  assert.ok(!/first-party analytics|how the site is used|linking a chat conversation to your visit/i.test(s), `${name} has no analytics claim`);
}

// The privacy Cookies section says there are no site analytics, and the table lists emruz_chat as the only improvement cookie
const start = texts.privacy.indexOf('<h2 id="cookies">');
const cookies = texts.privacy.slice(start, texts.privacy.indexOf('</table>', start));
assert.ok(cookies.includes("We don&apos;t run site analytics."));
const improvementRows = [...cookies.matchAll(/<tr><td>([^<]+)<\/td><td>Improvement<\/td>/g)].map((m) => m[1]);
assert.deepEqual(improvementRows, ['emruz_chat']);

// Improvement consent gates only the chat ID in code: hasImprovementConsent is used by the chat log alone
const walk = (d: string): string[] =>
  readdirSync(new URL(`../${d}`, import.meta.url)).flatMap((n) => {
    const p = `${d}/${n}`;
    return statSync(new URL(`../${p}`, import.meta.url)).isDirectory() ? walk(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
const users = walk('src').filter((p) => p !== 'src/lib/server/privacy.ts' && /hasImprovementConsent\(/.test(read(p)));
assert.ok(users.length > 0, 'something reads improvement consent');
for (const p of users) assert.ok(p.startsWith('src/modules/chat/'), `${p} reads improvement consent; update #182 texts`);

console.log('consent-text ok');
