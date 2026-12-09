// Header dropdowns scroll inside when taller than the window (#148). Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const header = read('src/components/Header.tsx');
const account = read('src/components/AccountMenu.tsx');

// One shared class: capped below the header, scrolls inside, no scroll chaining
{
  const m = account.match(/export const menuScroll = '([^']+)';/);
  assert.ok(m, 'menuScroll is exported from AccountMenu');
  const cls = m[1].split(' ');
  assert.ok(cls.some((c) => /^max-h-\[calc\(100dvh-\d+(\.\d+)?rem\)\]$/.test(c)), 'max height is the window minus the header');
  assert.ok(cls.includes('overflow-y-auto'), 'scrolls inside');
  assert.ok(cls.includes('overscroll-contain'), 'does not scroll the page behind');
  assert.ok(!cls.some((c) => /^h-|^min-h-/.test(c)), 'short menus keep their natural height');
}

// Every desktop panel uses it: main nav groups, Admin, account menu
{
  assert.match(header, /import AccountMenu, \{[^}]*\bmenuScroll\b[^}]*\} from '\.\/AccountMenu';/);
  assert.match(header, /w-\[26rem\] bg-page rounded-xl border border-line shadow-xl p-2 \$\{menuScroll\}/, 'main nav group panel');
  assert.match(header, /<ul className=\{`w-72 bg-page rounded-xl border border-line shadow-xl p-2 \$\{menuScroll\}`\}>/, 'Admin panel');
  assert.match(account, /absolute right-0 top-full mt-2 w-72[^`]*\$\{menuScroll\}/, 'account menu panel');
}

// Hover to open still wraps the panel, so scrolling inside it keeps it open
{
  const admin = header.slice(header.indexOf("setOpenMenu('Admin')"));
  assert.match(header, /onMouseEnter=\{\(\) => setOpenMenu\('Admin'\)\} onMouseLeave=\{\(\) => setOpenMenu\(null\)\}/);
  assert.ok(admin.indexOf('${menuScroll}') > 0 && admin.indexOf('${menuScroll}') < admin.indexOf('</div>\n          )}'), 'Admin panel sits inside the hover wrapper');
  assert.match(header, /onMouseEnter=\{\(\) => setOpenMenu\(group\.label\)\}/);
}

// The Admin menu is long enough to need it; every item stays a link
{
  const items = account.slice(account.indexOf('export function adminLinks'), account.indexOf('/** Sign out'));
  assert.ok((items.match(/href: '\//g) ?? []).length >= 15, 'long Admin menu');
}
