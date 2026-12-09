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
for (const seg of ['', 'motiv', 'motiv/download', 'motiv/brain', 'kits']) {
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
assert.match(layout, /openGraph: OPEN_GRAPH_BASE,/, 'layout uses the shared Open Graph base');
const twitter = layout.slice(layout.indexOf('twitter: {'), layout.indexOf('\n  },', layout.indexOf('twitter: {')));
assert.doesNotMatch(twitter, /\b(title|description|images):/, 'layout twitter has no fixed title, description or image');
const helper = read('src/lib/metadata.ts');
const base = helper.slice(helper.indexOf('OPEN_GRAPH_BASE ='), helper.indexOf('as const'));
assert.doesNotMatch(base, /\b(title|description|images|url):/, 'the shared Open Graph base has no title, description, image or url');

// pageMetadata puts the bare title in the link preview and the template only on the tab title
const { pageMetadata } = await import('../src/lib/metadata.ts');
const dl = pageMetadata({ title: 'Download Motiv', description: 'D' });
assert.equal(dl.title, 'Download Motiv');
assert.deepEqual(dl.openGraph, { type: 'website', locale: 'en_US', siteName: 'Emruz', title: 'Download Motiv', description: 'D' });
assert.deepEqual(dl.twitter, { card: 'summary_large_image', title: 'Download Motiv', description: 'D' });
assert.deepEqual(pageMetadata({ title: 'Emruz kits', description: 'D', absolute: true }).title, { absolute: 'Emruz kits' });

// The product pages use pageMetadata with their own title and description
const pages: Record<string, RegExp> = {
  'src/app/motiv/page.tsx': /title: 'Motiv: private AI meeting assistant'/,
  'src/app/motiv/download/page.tsx': /title: 'Download Motiv'/,
  'src/app/motiv/brain/page.tsx': /title: 'Motiv Brain: /,
  'src/app/kits/page.tsx': /title: `\$\{KITS_NAME\}: [\s\S]*?absolute: true/,
};
for (const [p, title] of Object.entries(pages)) {
  const src = read(p);
  assert.match(src, /export const metadata = pageMetadata\(\{[\s\S]*?description:/, `${p} uses pageMetadata with a description`);
  assert.match(src, title, `${p} has its own title`);
}

// A page that sets openGraph loses its parent segment's preview image, so its own segment needs one
for (const p of sources.filter((p) => p.endsWith('/page.tsx') && /pageMetadata\(/.test(read(p)))) {
  const img = path.join(path.dirname(p), 'opengraph-image.tsx');
  assert.ok(existsSync(path.join(root, img)), `${p} uses pageMetadata, so ${img} exists`);
}

// A page title that already names Emruz skips the " | Emruz" template, so tabs and previews don't say it twice
const repeats = sources
  .filter((p) => /\/(page|layout)\.tsx$/.test(p) && p !== 'src/app/layout.tsx')
  .filter((p) => !/pageMetadata\(\{(?:(?!\n\}\);)[\s\S])*absolute: true/.test(read(p)))
  .flatMap((p) => [...read(p).matchAll(/^\s*(?:export const metadata = \{ )?title: (['`].*?(?:Emruz|KITS_NAME).*?['`])/gm)].map((m) => `${p}: ${m[1]}`));
assert.deepEqual(repeats, [], 'titles naming Emruz use { absolute: ... } or pageMetadata absolute');

console.log('link-previews: ok');
