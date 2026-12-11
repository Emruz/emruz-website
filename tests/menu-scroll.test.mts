// Header dropdowns scroll inside when taller than the window, and show when
// there is more below (#148). Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const header = read('src/components/Header.tsx');
const account = read('src/components/AccountMenu.tsx');
const panel = read('src/components/MenuPanel.tsx');

// One shared class: capped below the header, scrolls inside, no scroll chaining
{
  const m = panel.match(/export const menuScroll = '([^']+)';/);
  assert.ok(m, 'menuScroll is exported from MenuPanel');
  const cls = m[1].split(' ');
  assert.ok(cls.some((c) => /^max-h-\[calc\(100dvh-\d+(\.\d+)?rem\)\]$/.test(c)), 'max height is the window minus the header');
  assert.ok(cls.includes('overflow-y-auto'), 'scrolls inside');
  assert.ok(cls.includes('overscroll-contain'), 'does not scroll the page behind');
  assert.ok(!cls.some((c) => /^h-|^min-h-/.test(c)), 'short menus keep their natural height');
  assert.match(panel, /className=\{`\$\{className\} \$\{menuScroll\}`\}/, 'the panel applies it');
}

// "More below" shows only while items are hidden below, and scrolls on click
{
  assert.match(panel, /^'use client';/);
  assert.match(panel, /el\.scrollHeight - el\.scrollTop - el\.clientHeight > \d/, 'more = content below the fold');
  assert.match(panel, /new ResizeObserver\(check\)/, 'checked on open and on resize');
  assert.match(panel, /addEventListener\('scroll', check, \{ passive: true \}\)/, 'checked while scrolling');
  assert.match(panel, /ro\.disconnect\(\);/);
  assert.match(panel, /removeEventListener\('scroll', check\)/);
  assert.match(panel, /\{more && \(/, 'hidden when nothing is below');
  assert.match(panel, /More below <ChevronDown/);
  assert.match(panel, /sticky -bottom-2 h-0 -mx-2/, 'pinned to the panel edge (past the p-2 padding) without adding height');
  assert.match(panel, /onClick=\{scrollMore\}/);
  assert.match(panel, /prefers-reduced-motion: reduce/, 'no smooth scroll when motion is reduced');
  assert.match(panel, /tabIndex=\{-1\}/, 'not a stray tab stop');
  assert.doesNotMatch(panel, /gradient/, 'flat bar, no gradient (DESIGN.md)');
}

// Every desktop panel uses it: main nav groups, Admin, account menu
{
  assert.match(header, /import MenuPanel from '\.\/MenuPanel';/);
  assert.match(account, /import MenuPanel from '\.\/MenuPanel';/);
  assert.match(header, /<MenuPanel className="w-\[26rem\] bg-page rounded-xl border border-line shadow-xl p-2">/, 'main nav group panel');
  assert.match(header, /<MenuPanel className="w-72 bg-page rounded-xl border border-line shadow-xl p-2">\s*<ul>/, 'Admin panel');
  assert.match(account, /<MenuPanel className="absolute right-0 top-full mt-2 w-72 [^"]*">/, 'account menu panel');
  assert.equal((header.match(/<MenuPanel /g) ?? []).length, (header.match(/<\/MenuPanel>/g) ?? []).length);
}

// Hover to open still wraps the panels, so scrolling inside keeps them open
{
  assert.match(header, /onMouseEnter=\{\(\) => setOpenMenu\('Admin'\)\} onMouseLeave=\{\(\) => setOpenMenu\(null\)\}/);
  assert.match(header, /onMouseEnter=\{\(\) => setOpenMenu\(group\.label\)\}/);
}

// The Admin menu is long enough to need it
{
  const items = account.slice(account.indexOf('export function adminLinks'), account.indexOf('/** Sign out'));
  assert.ok((items.match(/href: '\//g) ?? []).length >= 15, 'long Admin menu');
}
console.log('menu scroll tests passed');
