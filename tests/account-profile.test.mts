// Account and profile (#180): /profile is about the person, /account is what they bought, and every
// link points at a page that exists. /motiv/account is only a redirect for installed Motiv builds.
// Run: node --conditions=react-server --experimental-strip-types tests/account-profile.test.mts
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), 'utf8');

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const p = join(dir, name);
    if (statSync(join(root, p)).isDirectory()) files(p, out);
    else if (/\.(ts|tsx|mts)$/.test(name)) out.push(p);
  }
  return out;
}
const src = files('src');

// ---------- Pages ----------
for (const p of ['src/app/account/page.tsx', 'src/app/profile/page.tsx', 'src/app/profile/delete/page.tsx', 'src/app/profile/export/route.ts']) {
  assert.ok(existsSync(join(root, p)), `${p} exists`);
}
for (const p of ['src/app/motiv/account', 'src/app/account/delete', 'src/app/account/export']) assert.ok(!existsSync(join(root, p)), `${p} is gone`);

const account = read('src/app/account/page.tsx');
for (const id of ['subscriptions', 'kits', 'claim']) assert.match(account + read('src/app/account/KitsSection.tsx'), new RegExp(`id="${id}"`), `/account has #${id}`);
assert.doesNotMatch(account, /identities|unlinkIdentity|id="signin"/, 'sign-in is not on /account');
assert.doesNotMatch(read('src/app/account/KitsSection.tsx'), /connectedApps|revokeApp/, 'connected apps are not on /account');

const profile = read('src/app/profile/page.tsx') + read('src/app/profile/SignInMethods.tsx') + read('src/app/profile/ConnectedApps.tsx');
for (const id of ['signin', 'apps', 'data']) assert.match(profile, new RegExp(`id="${id}"`), `/profile has #${id}`);
assert.match(profile, /href="\/profile\/export"/);
assert.match(profile, /href="\/profile\/delete"/);

// ---------- No link to the old paths ----------
for (const f of src) {
  const s = read(f);
  assert.doesNotMatch(s, /\/motiv\/account/, `${f} links to /motiv/account`);
  assert.doesNotMatch(s, /\/account\/(delete|export)/, `${f} links to the old data pages`);
}
for (const f of ['README.md', ...readdirSync(join(root, 'docs')).map((n) => `docs/${n}`)]) {
  // Only the redirect may be named
  const named = read(f).split('\n').filter((l) => l.includes('/motiv/account') && !/redirect/i.test(l));
  assert.deepEqual(named, [], `${f} still names /motiv/account`);
}

// ---------- Internal links resolve to a page ----------
const routes = new Set(
  files('src/app')
    .filter((f) => /\/(page\.tsx|route\.ts)$/.test(f))
    .map((f) => f.replace(/^src\/app/, '').replace(/\/(page\.tsx|route\.ts)$/, '') || '/'),
);
for (const f of src) {
  for (const m of read(f).matchAll(/["'`](\/(?:account|profile)(?:\/[a-z-]+)?)(?:[?#][^"'`]*)?["'`]/g)) {
    assert.ok(routes.has(m[1]), `${f}: ${m[1]} is not a page`);
  }
}

// ---------- Menu, robots, redirect, outside links ----------
const menu = read('src/components/AccountMenu.tsx');
const links = menu.slice(menu.indexOf('export function accountLinks'), menu.indexOf('return { links }'));
assert.match(links, /\{ label: 'Your profile', href: '\/profile' \},\s*\{ label: 'Your account', href: '\/account' \},/);
assert.doesNotMatch(links, /href: '\/(account|profile)#/, 'no anchor items in the menu');
assert.match(read('src/app/robots.ts'), /'\/account', '\/profile'/);
assert.match(read('next.config.ts'), /\{ source: "\/motiv\/account", destination: "\/account", permanent: false \}/);
assert.match(read('src/lib/server/config.ts'), /manageUrl: `\$\{SITE_URL\}\/account`/);
assert.match(read('src/lib/server/renewal-core.ts'), /CANCEL_PATH = '\/account'/);
assert.match(read('src/app/api/motiv/portal/route.ts'), /return_url: `\$\{SITE_URL\}\/account`/);
assert.match(read('src/app/api/kits/portal/route.ts'), /return_url: `\$\{SITE_URL\}\/account#kits`/);

console.log('account-profile: ok');
