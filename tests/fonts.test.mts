// Fonts (#161): body text is Source Sans 3, headings Outfit, both self-hosted from public/fonts
// with their OFL texts. No Geist file or reference remains. The footer legal links wrap at 375px.
// Run: node --experimental-strip-types tests/fonts.test.mts
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const css = read('src/app/globals.css');

// Every @font-face file exists and is a woff2.
const urls = [...css.matchAll(/url\("(\/fonts\/[^"]+)"\)/g)].map((m) => m[1]);
assert.ok(urls.length >= 4, 'expected Outfit and Source Sans 3 @font-face blocks');
for (const u of urls) {
  const buf = readFileSync(path.join(root, 'public', u));
  assert.equal(buf.subarray(0, 4).toString('latin1'), 'wOF2', `${u} is not woff2`);
}

// Source Sans 3: latin and latin-ext, variable weight covering 400 to 700.
const ss3 = [...css.matchAll(/@font-face\s*{[^}]*font-family:\s*"Source Sans 3"[^}]*}/g)].map((m) => m[0]);
assert.equal(ss3.length, 2);
for (const block of ss3) assert.match(block, /font-weight:\s*200 900;/);
assert.ok(ss3.some((b) => b.includes('source-sans-3-latin-wght-normal.woff2')));
assert.ok(ss3.some((b) => b.includes('source-sans-3-latin-ext-wght-normal.woff2')));

// Body uses Source Sans 3 with system-ui fallbacks; headings stay Outfit.
assert.match(css, /body\s*{[^}]*font-family:\s*"Source Sans 3", system-ui, -apple-system, "Segoe UI", Arial, sans-serif;/);
assert.match(css, /h1, h2, h3, h4, h5, h6\s*{[^}]*font-family:\s*"Outfit"/);

// Licenses are next to the font files.
assert.match(read('public/fonts/OFL-SourceSans3.txt'), /SIL Open Font License, Version 1\.1/);
assert.ok(existsSync(path.join(root, 'public/fonts/OFL-Outfit.txt')));

// No Geist anywhere in the shipped code or fonts.
const fonts = readdirSync(path.join(root, 'public/fonts'));
assert.deepEqual(fonts.filter((n) => /geist/i.test(n)), []);
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`],
  );
for (const f of walk('src')) assert.doesNotMatch(read(f), /geist/i, `${f} mentions Geist`);

// Footer legal links wrap instead of pushing the page sideways at 375px.
assert.match(read('src/components/Footer.tsx'), /flex flex-wrap justify-center md:justify-end gap-x-6 gap-y-2">\s*{sections\.legal/);

console.log('fonts: ok');
