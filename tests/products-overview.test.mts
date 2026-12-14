// Products overview (#186): /products lists every Emruz product with its status and a link; Brain and the Suite
// follow their founder offers and the Suite sales setting; Partner Workbench opens its own section with the owner's
// wording and a tagged contact link; /products no longer redirects; nav, footer, home, sitemap and the site search
// link it. Statuses and wording: PM panel product/pm/panel/products-overview (owner, 2026-12-14). Run: npm test
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if ((spec.startsWith('.') || spec.startsWith('@/')) && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) {
        const s = spec.startsWith('@/') ? new URL(`../src/${spec.slice(2)}`, import.meta.url).href : spec;
        return next(`${s}.ts`, ctx);
      }
      throw e;
    }
  },
});

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (t: string) => t.replace(/\s+/g, ' ');
const { overviewProducts, overviewStatus, OVERVIEW_STATUS_LABEL, WORKBENCH_CONTACT_HREF } = await import('../src/content/products.ts');
const { mainNav, sitePages, findPages } = await import('../src/content/navigation.ts');

// ---------- Five products, in order, each with a link ----------
assert.deepEqual(overviewProducts.map((p) => p.slug), ['motiv', 'motiv-brain', 'kits', 'suite', 'workbench']);
assert.deepEqual(overviewProducts.map((p) => p.href), ['/motiv', '/motiv/brain', '/kits', '/suite', '/products#workbench'], 'product pages stay where they are');
for (const p of overviewProducts) {
  assert.ok(p.value && p.audience && p.linkLabel, `${p.slug}: what it does, who it's for, a link`);
}
assert.ok(!overviewProducts.some((p) => /EDR|MDR|XDR|WhiteDog/.test(`${p.name} ${p.value}`)), 'managed security is a service, not listed');

// ---------- Statuses ----------
assert.deepEqual(OVERVIEW_STATUS_LABEL, { available: 'Available', founder: 'Founder reservations open', 'not-released': 'Not released yet' });
const closed = { suiteOnSale: false, brainFounderOpen: false, suiteFounderOpen: false };
const open = { suiteOnSale: false, brainFounderOpen: true, suiteFounderOpen: true };
const status = (s: typeof closed) => Object.fromEntries(overviewProducts.map((p) => [p.slug, overviewStatus(p.slug, s)]));
assert.deepEqual(status(open), { motiv: 'available', 'motiv-brain': 'founder', kits: 'available', suite: 'founder', workbench: 'not-released' });
assert.deepEqual(status(closed), { motiv: 'available', 'motiv-brain': 'not-released', kits: 'available', suite: 'not-released', workbench: 'not-released' });
assert.equal(overviewStatus('suite', { ...open, suiteOnSale: true }), 'available', 'Suite on sale is available');
for (const p of overviewProducts.filter((p) => p.reserveHref)) assert.match(p.reserveHref!, /#founder$/, `${p.slug}: reserve opens the founder offer`);

// ---------- The page ----------
const page = read('src/app/products/page.tsx');
assert.match(page, /publicOfferView\(BRAIN_PRODUCT\)/);
assert.match(page, /publicOfferView\(SUITE_PRODUCT\)/);
assert.match(page, /suiteOnSale: settings\.suiteSalesOpen/);
assert.match(page, /v\.phase === 'open' && !v\.expired && v\.left > 0/, 'founder open: same rule as the product pages');
assert.match(page, /export const metadata = pageMetadata\(/);
assert.ok(existsSync(new URL('../src/app/products/opengraph-image.tsx', import.meta.url)), 'link preview image');
assert.match(page, /<section id="workbench"/);
assert.match(
  flat(page),
  /For security consultants and service providers who run assessments for their clients\. Plan the assessment, collect answers and evidence, score maturity against NIST CSF 2\.0, and produce the report in one place\./,
  'Workbench wording approved by the owner',
);
assert.match(page, /Not released yet\./);
assert.match(page, /href=\{WORKBENCH_CONTACT_HREF\}/);
assert.equal(WORKBENCH_CONTACT_HREF, '/contact?topic=Partner%20Workbench', 'contact link tags the topic');
assert.match(read('src/app/contact/client.tsx'), /q\.get\('topic'\)/, '/contact prefills the topic');
assert.match(flat(page), /Nothing is charged until Motiv Brain is released\./);
assert.doesNotMatch(page, /<Link[^>]*>[^<]*<Link/, 'no nested links');

// ---------- Redirects: /products is a page; the managed security 308s stay ----------
const config = read('next.config.ts');
assert.doesNotMatch(config, /source: "\/products", destination/, 'no /products redirect');
// The old managed security paths still 308, but not the overview's link preview images (tests/managed-security-paths.test.mts resolves them)
assert.match(config, /source: "\/products\/:path\(\(\?!opengraph-image\|twitter-image\)\[\^\/\]\+\)", destination: "\/services\/managed-security\/:path", permanent: true/);

// ---------- Links ----------
const products = mainNav[0];
assert.equal(products.label, 'Products');
assert.equal(products.overview?.href, '/products');
assert.deepEqual(products.children?.map((c) => c.href), overviewProducts.map((p) => p.href), 'menu matches the overview');
assert.match(read('src/components/Footer.tsx'), /\{ label: 'All products', href: '\/products' \}/, 'footer Products column');
assert.match(read('src/app/page.tsx'), /<Link href="\/products"/, 'home products band');
assert.match(read('src/app/sitemap.ts'), /url: `\$\{baseUrl\}\/products`/, 'sitemap');
assert.ok(sitePages().some((p) => p.href === '/products'), 'not-found search lists /products');
assert.ok(findPages(sitePages(), 'workbench').some((p) => p.href === '/products#workbench'), 'search finds Partner Workbench');

console.log('products overview tests passed');
