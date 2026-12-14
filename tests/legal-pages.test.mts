// Legal pages (#184): one Privacy, one EULA and one Security document, each with a section per product and
// shared text once; the old per-product pages answer 308 to their section and nothing links them; the footer
// legal row is Privacy, Terms and Cookie settings; the Legal menu lists the rest. Run: npm test
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
const { LEGAL_SECTIONS, LEGAL_MENU, FOOTER_LEGAL, LEGACY_LEGAL_REDIRECTS, legalHref } = await import('../src/content/legal.ts');
const { ASSISTANT_NAME } = await import('../src/lib/brand.ts');

// ---------- Five product sections, in order, in each document ----------
assert.deepEqual(
  LEGAL_SECTIONS.map((s) => s.id),
  ['motiv', 'brain', 'kits', 'chat', 'workbench'],
);
assert.equal(LEGAL_SECTIONS.find((s) => s.id === 'workbench')!.label, 'Partner Workbench', 'workbench section is Partner Workbench, not "partner"');
assert.equal(LEGAL_SECTIONS.find((s) => s.id === 'chat')!.label, `${ASSISTANT_NAME} chat`);

const docs = { privacy: 'src/app/privacy/page.tsx', eula: 'src/app/eula/page.tsx', security: 'src/app/security/page.tsx' } as const;
for (const [doc, file] of Object.entries(docs)) {
  const page = read(file);
  const ids = [...page.matchAll(/<h2 id="([a-z]+)"/g)].map((m) => m[1]);
  const products = ids.filter((id) => LEGAL_SECTIONS.some((s) => s.id === id));
  assert.deepEqual(products, LEGAL_SECTIONS.map((s) => s.id), `${doc}: one section per product, in order`);
  assert.match(page, /\n      sections\n/, `${doc}: shows the product links`);
  const updated = doc === 'eula' ? '14 December 2026' : '13 December 2026';
  assert.match(page, new RegExp(`updated="${updated}"`), `${doc}: last-updated date`);
  // Unreleased products say so
  for (const id of ['chat', 'workbench']) {
    const at = page.indexOf(`<h2 id="${id}"`);
    const next = page.indexOf('<h2', at + 4);
    assert.match(page.slice(at, next), /not released yet/, `${doc}#${id}: not released yet`);
  }
}

// ---------- Shared text once per document ----------
const privacy = read(docs.privacy);
const eula = read(docs.eula);
const security = read(docs.security);
for (const [doc, page, heads] of [
  ['privacy', privacy, ['<h2 id="rights">Your choices and rights</h2>', '<h2>Changes</h2>', '<h2>Contact</h2>', '<h2>Children</h2>']],
  ['eula', eula, ['<h3>No warranty</h3>', '<h3>Limitation of liability</h3>', '<h3>Law</h3>', '<h3>Contact</h3>', '<h3>Restrictions</h3>']],
  ['security', security, ['<h2 id="report">', '<h2 id="hosting">']],
] as const) {
  for (const h of heads) assert.equal(page.split(h).length - 1, 1, `${doc}: ${h} once`);
}
assert.equal(privacy.split('mailto:${LEGAL_CONTACT}').length - 1, 2, 'privacy: legal@ in request steps and Contact only');

// Product text moved over: Motiv privacy, EULA and sheet; kits statement; Brain from motiv-brain docs/privacy.md
const flat = (t: string) => t.replace(/\s+/g, ' ');
assert.match(flat(privacy), /Voiceprints and their clips are biometric data/);
assert.match(flat(privacy), /no accounts, telemetry, analytics, crash reports or update checks/, 'Brain: Emruz receives nothing');
assert.match(flat(privacy), /never stored by Brain/, 'Brain: recovery key not stored');
assert.match(flat(privacy), /We also run the chat on other organizations&apos;/, 'chat text in #chat');
assert.ok(privacy.indexOf('We also run the chat') > privacy.indexOf('<h2 id="chat"'), 'chat text sits in the chat section');
assert.ok(privacy.indexOf('When you use Ask Emruz') < privacy.indexOf('<h2 id="motiv"'), 'Ask Emruz stays site-wide');
assert.match(flat(eula), /A lifetime plan doesn&apos;t pause\./);
assert.match(flat(eula), /If this agreement and the terms of service differ, the terms of service apply\./, 'eula: terms of service win');
assert.doesNotMatch(flat(eula), /differ about a purchase/, 'kits: no second precedence line');
// Liability cap the same in /terms and /eula: 6 months, no floor (owner, 2026-12-14; lawyer question 23)
const terms = flat(read('src/app/terms/page.tsx'));
for (const [doc, text] of [['terms', terms], ['eula', flat(eula)]] as const) {
  assert.match(text, /the total amount you paid us in the 6 months before the claim\./, `${doc}: 6-month cap`);
  assert.match(text, /Some places don&apos;t allow these limits, so they may not all apply to you\./, `${doc}: limits may not apply`);
  assert.match(text, /If you are a consumer, you keep the protections the law where you live gives you, and you can bring a claim in the courts there\./, `${doc}: consumer protections`);
}
assert.doesNotMatch(flat(eula), /12 months/, 'eula: no 12-month cap');
assert.doesNotMatch(eula, /\$50/, 'eula: no $50 floor');
assert.match(flat(eula), /don&apos;t resell, republish or redistribute the skills/, 'kits: no resale or sharing');
assert.match(flat(eula), /href="\/terms#kits"/);
assert.match(flat(eula), /href="\/terms#brain"/);
assert.match(flat(security), /connections\(motivLeaseDays\)/);
assert.match(flat(security), /LIMITS\./);
assert.match(flat(security), /No Emruz service is needed to restore/, 'Brain: restore without Brain');
assert.doesNotMatch(security, /LEGAL_CONTACT/, 'security reports go to security@');

// ---------- Old pages gone, 308 to their section ----------
for (const { source } of LEGACY_LEGAL_REDIRECTS) {
  assert.ok(!existsSync(new URL(`../src/app${source}/page.tsx`, import.meta.url)), `${source} page removed`);
}
assert.deepEqual(LEGACY_LEGAL_REDIRECTS, [
  { source: '/motiv/privacy', destination: '/privacy#motiv' },
  { source: '/motiv/eula', destination: '/eula#motiv' },
  { source: '/motiv/security', destination: '/security#motiv' },
  { source: '/kits/security', destination: '/security#kits' },
]);
const config = read('next.config.ts');
for (const { source, destination } of LEGACY_LEGAL_REDIRECTS) {
  assert.ok(
    config.includes(`{ source: "${source}", destination: "${destination}", permanent: true }`),
    `next.config.ts: ${source} answers 308 to ${destination}`,
  );
}

// No page, component or content file links an old path (comments naming them are fine)
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|mts)$/.test(p) ? [p] : [];
  });
}
const old = /['"`(]\/(motiv\/(privacy|eula|security)|kits\/security)\b/;
for (const f of files('src')) {
  if (f === join('src', 'content', 'legal.ts')) continue;
  assert.doesNotMatch(readFileSync(f, 'utf8'), old, `${f} links an old legal path`);
}

// ---------- Footer, Legal menu, product pages, search, sitemap ----------
assert.deepEqual(FOOTER_LEGAL.map((l) => l.label), ['Privacy', 'Terms', 'Cookie settings']);
assert.deepEqual(FOOTER_LEGAL.map((l) => l.href), ['/privacy', '/terms', '/cookies']);
assert.match(read('src/components/Footer.tsx'), /legal: FOOTER_LEGAL/);
assert.deepEqual(LEGAL_MENU.map((l) => l.href), ['/privacy', '/terms', '/eula', '/security', '/privacy/request', '/cookies']);
const legalPage = read('src/components/LegalPage.tsx');
assert.match(legalPage, /LEGAL_MENU\.map/);
assert.ok(
  legalPage.indexOf('LEGAL_MENU.map') < legalPage.indexOf('WhiteDog Cyber terms') &&
    legalPage.indexOf('WhiteDog Cyber terms') < legalPage.indexOf('mailto:${LEGAL_CONTACT}'),
  'menu, then the WhiteDog Cyber line, then legal@',
);
assert.equal(legalHref('eula', 'kits'), '/eula#kits');

const motiv = read('src/app/motiv/page.tsx');
for (const h of ['/privacy#motiv', '/security#motiv', '/eula#motiv']) assert.ok(motiv.includes(`href="${h}"`), `/motiv links ${h}`);
const brain = read('src/app/motiv/brain/page.tsx');
for (const h of ['/privacy#brain', '/security#brain', '/eula#brain']) assert.ok(brain.includes(`href="${h}"`), `/motiv/brain links ${h}`);
const kits = read('src/app/kits/page.tsx');
for (const h of ['/security#kits', '/eula#kits']) assert.ok(kits.includes(`href="${h}"`), `/kits links ${h}`);
assert.match(kits.replace(/\s+/g, ' '), /By buying, you agree to the <Link href="\/terms#kits"[^>]*>kits terms<\/Link> in our terms of service and the <Link href="\/eula#kits"[^>]*>kits license<\/Link>\./, 'the kits buy line names the terms and the license');
assert.match(read('src/app/oauth/authorize/Consent.tsx'), /href="\/security#kits"/, 'kits consent page links its section');

const sitemap = read('src/app/sitemap.ts');
for (const p of ['/privacy', '/terms', '/eula', '/security']) assert.ok(sitemap.includes(`\${baseUrl}${p}\``), `sitemap lists ${p}`);
const nav = read('src/content/navigation.ts');
assert.match(nav, /href: '\/security'/);
assert.match(nav, /href: '\/eula'/);

console.log('legal pages tests passed');
