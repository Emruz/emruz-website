// Design tokens (#112): components use the role tokens from DESIGN.md (text-heading, bg-surface,
// border-line, bg-primary...), never raw Tailwind palette classes or arbitrary hex colors.
// Emails keep inline literal colors and are not checked.
// Run: node --conditions=react-server --experimental-strip-types tests/design-tokens.test.mts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p];
  });

const EMAILS = new Set(['src/lib/server/email.ts', 'src/lib/server/motiv-emails.ts']);
const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const UTIL = 'bg|text|border(?:-[trblxyse])?|divide|ring-offset|ring|from|via|to|outline|fill|stroke|placeholder|accent|decoration|caret|shadow';
const RAW = new RegExp(`(?<![\\w-])(?:${UTIL})-(?:(?:${PALETTE})-\\d{2,3}|white|black|\\[#[0-9a-fA-F]{3,8}\\])(?![\\w-])`, 'g');
const RADIUS = /(?<![\w-])(?:[a-z]+:)*rounded(?:-md)?(?![\w-])/g;

export function rawColors(src: string): string[] {
  return src.match(RAW) ?? [];
}
export function oldRadii(src: string): string[] {
  return src.match(RADIUS) ?? [];
}

// ---------- The checks catch a planted class ----------
{
  assert.deepEqual(rawColors(`<p className="mt-2 text-gray-400">`), ['text-gray-400']);
  assert.deepEqual(rawColors(`cls = 'hover:bg-indigo-50 border-[#4F46E5]'`), ['bg-indigo-50', 'border-[#4F46E5]']);
  assert.deepEqual(rawColors(`'bg-white/10 text-white'`), ['bg-white', 'text-white']);
  assert.deepEqual(rawColors(`'text-heading bg-surface border-line text-on-dark-muted from-primary to-accent'`), []);
  assert.deepEqual(oldRadii(`'px-2 rounded border' 'md:rounded-md'`), ['rounded', 'md:rounded-md']);
  assert.deepEqual(oldRadii(`'rounded-lg rounded-xl rounded-full rounded-t-lg'`), []);
}

// ---------- No raw palette classes or old radii in src/ ----------
{
  const files = walk('src').filter((f) => /\.(ts|tsx|mts|js|jsx)$/.test(f) && !EMAILS.has(f));
  assert.ok(files.length > 100, 'source files found');
  const bad: string[] = [];
  for (const f of files) {
    const src = read(f);
    for (const c of rawColors(src)) bad.push(`${f}: ${c}`);
    for (const r of oldRadii(src)) bad.push(`${f}: ${r} (use rounded-lg, rounded-xl or rounded-full)`);
  }
  assert.deepEqual(bad, [], `raw palette classes or old radii:\n${bad.join('\n')}`);
}

// ---------- globals.css: tokens defined once; component CSS uses them ----------
const css = read('src/app/globals.css');
const theme = css.match(/@theme \{([\s\S]*?)\n\}/)?.[1] ?? '';
const token: Record<string, string> = Object.fromEntries(
  [...theme.matchAll(/--color-([a-z-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]),
);
{
  for (const t of ['page', 'surface', 'surface-tint', 'heading', 'body', 'muted', 'primary', 'primary-hover', 'on-primary',
    'accent', 'dark', 'on-dark', 'on-dark-muted', 'line', 'input', 'focus', 'success', 'warning', 'danger', 'info']) {
    assert.ok(token[t], `--color-${t} is defined in @theme`);
  }
  const afterTheme = css.slice(css.indexOf('/* Legal pages:'));
  assert.deepEqual(afterTheme.match(/#[0-9a-fA-F]{3,6}\b/g) ?? [], [], 'legal and article CSS use var(--color-*)');
  for (const [, name] of afterTheme.matchAll(/var\(--color-([a-z-]+)\)/g)) assert.ok(token[name], `--color-${name} exists`);
}

// ---------- The old :root color variables are gone ----------
{
  assert.ok(!/:root\s*\{/.test(css), 'no :root variable block; tokens live in @theme');
  assert.ok(!/--(?:brand-|text-primary|text-secondary|light-gray|border-light)/.test(css), 'old variables removed');
}

// ---------- Focus: a visible ring on every interactive element ----------
{
  const rule = css.match(/([^{}]*):focus-visible\s*\{\s*outline:\s*2px solid var\(--color-focus\);\s*outline-offset:\s*2px;/)?.[1] ?? '';
  for (const sel of ['a', 'button', 'input', 'textarea', 'select', 'summary', '[tabindex]']) {
    assert.ok(rule.includes(`${sel}:focus-visible`) || rule.includes(`${sel}:not`), `${sel} gets the focus ring`);
  }
  const files = walk('src').filter((f) => /\.(ts|tsx)$/.test(f) && !EMAILS.has(f));
  const off = files.filter((f) => /(?<![\w-])(?:focus(?:-visible)?:)?outline-(?:none|0|hidden)(?![\w-])/.test(read(f)));
  assert.deepEqual(off, [], 'no element removes the focus outline');
}

// ---------- Contrast: every text pair in DESIGN.md meets WCAG AA ----------
{
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(token[a]), lum(token[b])];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const pairs: [string, string, number][] = [
    ['heading', 'page', 4.5], ['body', 'page', 4.5], ['body', 'surface', 4.5], ['body', 'surface-tint', 4.5],
    ['muted', 'page', 4.5], ['muted', 'surface', 4.5], ['heading', 'surface-strong', 4.5],
    ['primary', 'page', 4.5], ['primary', 'surface', 4.5], ['primary', 'surface-tint', 4.5],
    ['on-primary', 'primary', 4.5], ['on-primary', 'primary-hover', 4.5], ['on-primary', 'accent', 4.5],
    ['on-dark', 'dark', 4.5], ['on-dark-muted', 'dark', 4.5], ['on-dark-muted', 'dark-raised', 4.5],
    ['danger-strong', 'danger-surface', 4.5], ['danger-strong', 'page', 4.5], ['on-primary', 'danger', 4.5],
    ['success-strong', 'success-surface', 4.5], ['success-strong', 'page', 4.5], ['on-primary', 'success-strong', 4.5],
    ['warning-strong', 'warning-surface', 4.5], ['warning-strong', 'page', 4.5],
    ['focus', 'page', 3],
  ];
  for (const [fg, bg, min] of pairs) {
    assert.ok(ratio(fg, bg) >= min, `${fg} on ${bg} is ${ratio(fg, bg).toFixed(2)}:1, needs ${min}:1`);
  }
  // The muted text color must never be the one that fails on white
  assert.ok(ratio('on-dark-muted', 'page') < 4.5, 'on-dark-muted stays a dark-background color');
}

// ---------- Flat color: no accent gradients or decorative blobs (#118) ----------
const ACCENT_GRADIENT = /(?<![\w-])bg-gradient-to-[a-z]+(?=[^'"`]*(?<![\w-])(?:from|via|to)-(?:accent|dark-accent|accent-surface)(?![\w-]))/g;
const BLOB = /(?<![\w-])(?:[a-z]+:)*(?:blur-3xl|animate-pulse)(?![\w-])/g;
export const accentGradients = (src: string) => src.match(ACCENT_GRADIENT) ?? [];
export const blobs = (src: string) => src.match(BLOB) ?? [];
{
  assert.deepEqual(accentGradients(`'bg-gradient-to-br from-primary to-accent text-on-primary'`), ['bg-gradient-to-br']);
  assert.deepEqual(accentGradients(`'bg-gradient-to-r from-dark via-dark-accent to-dark'`), ['bg-gradient-to-r']);
  assert.deepEqual(accentGradients(`'bg-gradient-to-br from-surface-tint to-accent-surface'`), ['bg-gradient-to-br']);
  assert.deepEqual(accentGradients(`'bg-dark text-on-dark' 'bg-accent-surface text-accent'`), []);
  assert.deepEqual(blobs(`'w-96 h-96 rounded-full filter blur-3xl opacity-20 animate-pulse'`), ['blur-3xl', 'animate-pulse']);
  assert.deepEqual(blobs(`'blur-sm backdrop-blur'`), []);
  const files = walk('src').filter((f) => /\.(ts|tsx)$/.test(f) && !EMAILS.has(f));
  const bad = files.flatMap((f) => [...accentGradients(read(f)), ...blobs(read(f))].map((c) => `${f}: ${c}`));
  assert.deepEqual(bad, [], `gradient bands with an accent stop or decorative blobs:\n${bad.join('\n')}`);
  assert.ok(!token['dark-accent'], 'dark-accent is gone with the gradient bands');
  assert.doesNotMatch(read('DESIGN.md'), /gradient stop/, 'DESIGN.md does not allow accent as a gradient stop');
  assert.match(read('DESIGN.md'), /\| No gradient bands or decorative blobs \|/, 'deliberate choice recorded');
}

console.log('design tokens: ok');
