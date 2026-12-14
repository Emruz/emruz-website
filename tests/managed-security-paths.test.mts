// Managed security pages live under /services/managed-security (#183): they are services resold from WhiteDog Cyber,
// not Emruz products. Old /products paths answer 308, the sitemap lists the new paths, nothing links /products/.
// Run: npm test
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

// src uses extensionless relative imports and the @/ alias; resolve them to .ts for Node.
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
const require = createRequire(import.meta.url);
const { match, compile } = require('next/dist/compiled/path-to-regexp');

const pkg = await import('../src/content/packages.ts');
const { addOnLines, families, MANAGED_SECURITY_COMPARE, MANAGED_SECURITY_PATH, managedSecurityHref, packageHref, addOnHref, POWERED_BY } = pkg;
const paths = [...families, ...addOnLines].map((f) => f.path);

assert.equal(MANAGED_SECURITY_PATH, '/services/managed-security');
assert.equal(MANAGED_SECURITY_COMPARE, '/services/managed-security/compare');
assert.deepEqual(
  [...paths].sort(),
  ['ddr', 'drm', 'dsb', 'edr', 'mdr', 'psa', 'spm', 'xdr', 'zti', 'ztna'],
  'four families and six individual services',
);
assert.equal(packageHref({ code: 'XDR-ES', family: 'XDR' }), '/services/managed-security/xdr#XDR-ES');
assert.equal(addOnHref({ family: addOnLines[0].slug }), managedSecurityHref(addOnLines[0].path));

// ---------- Pages live at the new paths, the old folder is gone ----------
assert.ok(existsSync('src/app/services/managed-security/compare/page.tsx'), 'compare page');
assert.ok(existsSync('src/app/services/managed-security/[family]/page.tsx'), 'family page');
// #186: /products is the overview of Emruz's own products; nothing below it (those paths are 308s)
assert.deepEqual(readdirSync('src/app/products').sort(), ['opengraph-image.tsx', 'page.tsx'], 'only the overview under /products');

// ---------- Redirects: every old /products path answers 308 to its new path ----------
const nextConfig = (await import('../next.config.ts')).default;
const redirects = await nextConfig.redirects!();
const resolve = (path: string) => {
  for (const r of redirects) {
    const m = match(r.source, { decode: decodeURIComponent, sensitive: false })(path);
    if (m) return { to: compile(r.destination, { validate: false })(m.params), permanent: r.permanent };
  }
  return null;
};
for (const p of ['compare', ...paths]) {
  const r = resolve(`/products/${p}`);
  assert.deepEqual(r, { to: `/services/managed-security/${p}`, permanent: true }, `/products/${p} answers 308`);
}
assert.equal(resolve('/products'), null, '/products is a page again, no redirect (#186)');
// The overview's link preview image lives below /products and must not answer 308 (#186)
for (const img of ['/products/opengraph-image', '/products/twitter-image']) assert.equal(resolve(img), null, `no redirect on ${img}`);
assert.deepEqual(resolve('/services/managed-security'), { to: MANAGED_SECURITY_COMPARE, permanent: false }, 'section opens on Compare');
assert.equal(resolve(MANAGED_SECURITY_COMPARE), null, 'no redirect loop on compare');
for (const p of paths) assert.equal(resolve(managedSecurityHref(p)), null, `no redirect on ${p}`);
assert.match(read('src/app/services/packages/page.tsx'), /permanentRedirect\(MANAGED_SECURITY_COMPARE\)/);

// ---------- Sitemap: compare and every family and service page, nothing below /products ----------
const sitemap = (await import('../src/app/sitemap.ts')).default();
const urls = sitemap.map((e: { url: string }) => e.url);
assert.ok(urls.includes(`https://emruz.com${MANAGED_SECURITY_COMPARE}`), 'sitemap lists compare');
for (const p of paths) assert.ok(urls.includes(`https://emruz.com/services/managed-security/${p}`), `sitemap lists ${p}`);
assert.ok(!urls.some((u: string) => u.includes('/products/')), 'no url below /products in the sitemap');
assert.equal(new Set(urls).size, urls.length, 'no duplicate sitemap urls');

// ---------- No source file links /products/ ----------
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|mts|md|json)$/.test(n) ? [p] : [];
  });
// The chat module's demo site and tests use /products/a as a stand-in path for another organization's site.
for (const f of walk('src').filter((f) => !f.startsWith('src/modules/chat/'))) {
  assert.doesNotMatch(read(f), /['"`(]\/products\/|\/products\/(compare|edr|mdr|xdr|ddr|spm|zti|ztna|psa|drm|dsb)\b/, `${f} links /products/`);
}

// ---------- Links: nav, footer, home and the Services page use the new compare path ----------
for (const f of ['src/content/navigation.ts', 'src/components/Footer.tsx', 'src/app/page.tsx']) {
  assert.ok(read(f).includes(`'${MANAGED_SECURITY_COMPARE}'`), `${f} links compare`);
}
assert.match(read('src/app/services/page.tsx'), /href=\{MANAGED_SECURITY_COMPARE\}/);
const { sitePages } = await import('../src/content/navigation.ts');
assert.ok(sitePages().some((p: { href: string }) => p.href === MANAGED_SECURITY_COMPARE), 'not-found search lists Managed Security');

// ---------- Breadcrumbs: Services > Managed Security > page ----------
const family = read('src/app/services/managed-security/[family]/page.tsx');
assert.equal((family.match(/\{ label: 'Managed Security', href: MANAGED_SECURITY_COMPARE \}/g) ?? []).length, 2, 'family and service pages');
assert.match(read('src/app/services/managed-security/compare/page.tsx'), /\{ label: 'Managed Security', href: MANAGED_SECURITY_COMPARE \},\n\s+\{ label: 'Compare' \}/);

// ---------- Wording: resold services, never Emruz products ----------
assert.equal(POWERED_BY, 'Resold from and powered by WhiteDog Cyber');
assert.equal(pkg.SOC_LINE, "Monitored and managed by WhiteDog Cyber's 24x7 SOC", 'owner, 2026-12-13: the SOC is WhiteDog Cyber\'s');
const wording = [
  'src/app/services/managed-security/compare/page.tsx',
  'src/app/services/managed-security/[family]/page.tsx',
  'src/components/PackagePortfolio.tsx',
  'src/components/IndividualServices.tsx',
  'src/components/ServicesGlossary.tsx',
  'src/components/LegalPage.tsx',
  'src/content/navigation.ts',
  'src/app/terms/page.tsx',
  'src/app/privacy/page.tsx',
];
for (const f of wording) {
  assert.doesNotMatch(read(f), /security products|Other products|Filter by product|our (EDR|MDR|XDR|ΔDR|24x7 SOC)/i, `${f} calls managed security a product`);
}
assert.match(read('src/app/terms/page.tsx'), /<h3>Managed security services<\/h3>/);
assert.match(read('src/app/terms/page.tsx'), /WhiteDog Cyber services that\s+Emruz resells; they are not Emruz products/);
assert.match(read('src/app/privacy/page.tsx'), /WhiteDog Cyber services that Emruz resells/);
assert.match(read('src/app/services/managed-security/compare/page.tsx'), /summary="Managed security services resold from WhiteDog Cyber/);
