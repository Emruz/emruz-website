// Site polish (#116): error pages, error messages with a next step, Windows note,
// sign-in copy, sentence case, touch targets, recommended plan. Run: npm test
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { findPages, sitePages } from '../src/content/navigation.ts';

const read = (p: string) => readFileSync(p, 'utf8');
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
const src = walk('src');

// ---------- Not-found and error pages ----------
{
  const nf = read('src/app/not-found.tsx');
  assert.match(nf, /<ErrorScreen/, 'a bad URL shows the branded page');
  assert.match(nf, /robots: \{ index: false \}/);
  const err = read('src/app/error.tsx');
  assert.match(err, /^'use client';/, 'error boundary is a client component');
  assert.match(err, /<ErrorScreen/, 'a thrown error shows the branded page');
  assert.match(err, /onClick=\{\(\) => retry\(\)\}/, 'Try again re-fetches the segment');
  assert.match(err, /error instanceof Error/);
  assert.doesNotMatch(err, /export default function Error\(/, 'the component does not shadow Error');
  const ge = read('src/app/global-error.tsx');
  assert.match(ge, /<html lang="en">/, 'global error renders its own document');
  assert.match(ge, /import '\.\/globals\.css';/);
  for (const href of ['href="/"', 'href="/contact"']) assert.ok(ge.includes(href), `global error links ${href}`);
  const screen = read('src/components/ErrorScreen.tsx');
  assert.match(screen, /href="\/"/, 'home');
  assert.match(screen, /href="\/contact"/, 'contact');
  assert.match(screen, /<SiteSearch pages=\{sitePages\(\)\} \/>/, 'search');
  assert.doesNotMatch(screen, /server-only|@\/lib\/server/, 'usable from the client error boundary');
  assert.match(read('src/components/SiteSearch.tsx'), /role="status" aria-live="polite"/, 'result count is announced');
}

// Search finds pages by name, description or path
{
  const pages = sitePages();
  assert.equal(new Set(pages.map((p) => p.href)).size, pages.length, 'no duplicates');
  for (const href of ['/', '/motiv', '/motiv/download', '/kits', '/contact']) assert.ok(pages.some((p) => p.href === href), `${href} is searchable`);
  assert.ok(findPages(pages, 'motiv DOWNLOAD').some((p) => p.href === '/motiv/download'));
  assert.ok(findPages(pages, 'kits').some((p) => p.href === '/kits'));
  assert.deepEqual(findPages(pages, '   '), [], 'nothing until a word is typed');
  assert.deepEqual(findPages(pages, 'zzzz-no-page'), []);
}

// ---------- Every error message says what to do next ----------
for (const f of src) {
  if (f.endsWith('licensing.ts')) continue; // read by Motiv; changing it needs approval
  for (const m of read(f).matchAll(/'(Something went wrong[^']*)'/g)) {
    assert.match(m[1], /try again|contact/i, `${f}: "${m[1]}" says what to do next`);
  }
}
assert.match(read('src/app/signin/page.tsx'), /cancelled: 'Sign-in was cancelled\. Choose a sign-in option below to try again\.'/);

// ---------- Windows note until the build is signed ----------
{
  const dl = read('src/app/motiv/download/page.tsx');
  assert.match(dl, /platform === 'windows' && !motivWindowsSigned/, 'note only for Windows, until signed');
  assert.match(dl, /Windows protected your PC[\s\S]*More info[\s\S]*Run anyway/);
  const core = read('src/lib/server/settings-core.ts');
  assert.match(core, /key: 'motiv_windows_signed'[^}]*kind: 'switch', fallback: 'false'/, 'a site setting, off by default');
}

// ---------- Sign-in ----------
{
  const page = read('src/app/signin/page.tsx');
  assert.match(page, /summary="One Emruz account for Motiv, Motiv Brain and the kits\."/);
  const opts = read('src/components/account/SignInOptions.tsx');
  assert.match(opts, /const ORDER = \['google', 'microsoft', 'apple'\];/, 'Google and Microsoft first');
  assert.ok(opts.indexOf('providers.map') < opts.indexOf('action="/auth/email"'), 'providers above the email link');
}

// ---------- Sentence case on button labels ----------
for (const f of src) {
  for (const m of read(f).matchAll(/label: '((?:Schedule|Get|Discuss|Explore|Learn|Contact|Perform|Subscribe|View)[^']*)'/g)) {
    const words = m[1].split(' ').slice(1);
    const caps = words.filter((w) => /^[A-Z][a-z]/.test(w) && !/^(AI|GRC|Motiv|Emruz|Pro|Brain|Kit|Kits|Claude)$/.test(w));
    assert.deepEqual(caps, [], `${f}: "${m[1]}" is sentence case`);
  }
}

// ---------- 44px targets: breadcrumbs, sub-navigation, tabs ----------
{
  const dh = read('src/components/DetailHeader.tsx');
  assert.match(dh, /className="crumb-link inline-flex min-h-11 items-center"/, 'breadcrumbs');
  assert.match(dh, /chip-link inline-flex min-h-11/, 'sub-navigation');
  assert.match(read('src/app/workbench/e/[id]/Tabs.tsx'), /inline-flex min-h-11 items-center px-4/, 'workbench tabs');
  assert.match(read('src/app/admin/insights/InsightEditor.tsx'), /role="tab"[\s\S]*min-h-11/, 'editor tabs');
}

// ---------- Annual is the recommended Motiv plan ----------
{
  const products = read('src/content/products.ts');
  assert.deepEqual([...products.matchAll(/plan: '(\w+)'[^}]*recommended: true/g)].map((m) => m[1]), ['annual'], 'only Annual is recommended');
  const page = read('src/app/motiv/page.tsx');
  assert.match(page, /'recommended' in plan && <span[^>]*>Recommended<\/span>/);
}

assert.ok(existsSync('src/app/not-found.tsx') && existsSync('src/app/error.tsx'));
console.log('site polish tests passed');
