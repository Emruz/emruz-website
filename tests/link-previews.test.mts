// Link previews (#130): every og:image the layout or pages name exists, each product has its own preview image,
// and pages put their own title in og:title instead of the site's default. Run: npm test
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p];
  });

// Image paths named in metadata (openGraph or twitter images, or an og-image file) must be in public/
const sources = walk('src').filter((p) => /\.(ts|tsx)$/.test(p));
const named = new Set<string>();
for (const p of sources) {
  const src = read(p);
  if (!/openGraph|twitter/.test(src)) continue;
  for (const m of src.matchAll(/['"`](?:\$\{[A-Z_]+\})?(\/[\w./-]+\.(?:jpe?g|png|gif|webp))['"`]/g)) named.add(m[1]);
}
for (const img of named) {
  assert.ok(existsSync(path.join(root, 'public', img)), `${img} is named as a preview image but is not in public/`);
}
assert.ok(!sources.some((p) => read(p).includes('og-image.jpg')), 'nothing points at the missing /og-image.jpg');

// Each product has its own preview image route, and the site has a default one
for (const seg of ['', 'motiv', 'motiv/brain', 'kits']) {
  const file = path.join('src/app', seg, 'opengraph-image.tsx');
  assert.ok(existsSync(path.join(root, file)), `${file} exists`);
  const src = read(file);
  for (const exp of ['alt', 'size', 'contentType']) assert.match(src, new RegExp(`export const ${exp}\\b`), `${file} exports ${exp}`);
  assert.match(src, /export default function Image/, `${file} exports the image`);
}
const card = read('src/lib/server/og-image.tsx');
assert.match(card, /width: 1200, height: 630/, 'preview images are 1200 by 630');
for (const logo of ['src/app/icon.svg', 'public/motiv/motiv-logo.svg']) {
  assert.ok(card.includes(logo.replace(/^\.\//, '')), `the card draws ${logo}`);
  assert.ok(existsSync(path.join(root, logo)), `${logo} exists`);
}

// The layout leaves og:title and twitter:title out, so Next.js fills them from each page's own title
const layout = read('src/app/layout.tsx');
const block = (key: string) => {
  const start = layout.indexOf(`${key}: {`);
  assert.ok(start >= 0, `layout sets ${key}`);
  return layout.slice(start, layout.indexOf('\n  },', start));
};
for (const key of ['openGraph', 'twitter']) {
  assert.doesNotMatch(block(key), /\b(title|description|images|url):/, `layout ${key} has no fixed title, description, image or url`);
}

// The product pages name their own title and description
const pages: Record<string, RegExp> = {
  'src/app/motiv/page.tsx': /title: 'Motiv: private AI meeting assistant'/,
  'src/app/motiv/download/page.tsx': /title: 'Download Motiv'/,
  'src/app/motiv/brain/page.tsx': /title: 'Motiv Brain: /,
  'src/app/kits/page.tsx': /title: `\$\{KITS_NAME\}: /,
};
for (const [p, title] of Object.entries(pages)) {
  const src = read(p);
  assert.match(src, title, `${p} has its own title`);
  assert.match(src, /export const metadata[\s\S]*?description:/, `${p} has its own description`);
}

console.log('link-previews: ok');
