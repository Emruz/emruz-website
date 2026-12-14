// Home, software first (#113, #141): the hero's one action, product cards, the Motiv Brain waitlist, business links,
// shared prices, the header nav and the waitlist's privacy coverage. Run: npm test
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';

// Fakes for the waitlist's server modules, so its functions and the form action run without a database
const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const g = 'globalThis.__wl';
const FAKES: Record<string, string> = {
  'server-only': 'export {};',
  './config': `export const SITE_URL = 'https://emruz.test';`,
  './db': `export const db = () => (strings, ...values) => { ${g}.queries.push(strings.join('?')); return Promise.resolve(${g}.rows.shift() ?? []); };`,
  '@/lib/server/db': `export const rateLimit = async (key) => { ${g}.limits.push(key); return ${g}.allow; };`,
  './email': `export const sendEmail = async (to, subject, body) => { if (${g}.failEmail) throw new Error('down'); ${g}.emails.push({ to, subject, body }); };`,
  'next/headers': `export const headers = async () => new Map([['x-nf-client-connection-ip', '203.0.113.9']]);`,
};
const ALIAS: Record<string, string> = {
  '@/lib/server/newsletter': '../src/lib/server/newsletter.ts',
  '@/lib/server/waitlist': '../src/lib/server/waitlist.ts',
};

registerHooks({
  resolve(spec, ctx, next) {
    if (spec in FAKES && (!spec.startsWith('./') || ctx.parentURL?.includes('/src/lib/server/'))) return fake(FAKES[spec]);
    if (spec in ALIAS) return { url: new URL(ALIAS[spec], import.meta.url).href, shortCircuit: true };
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const read = (p: string) => readFileSync(p, 'utf8');
const { softwareProducts, motivPlans, kitsFromUsd, motivPrivacy } = await import('../src/content/products.ts');
const { kitOffers } = await import('../src/content/kits.ts');
const { mainNav } = await import('../src/content/navigation.ts');
const home = read('src/app/page.tsx');

// ---------- Three products, in order, with one named link each ----------
assert.deepEqual(softwareProducts.map((p) => p.name), ['Motiv', 'Motiv Brain', 'Emruz kits']);
const [motiv, brain, kits] = softwareProducts;
assert.equal(motiv.href, '/motiv');
assert.equal(kits.href, '/kits');
for (const p of softwareProducts) {
  assert.match(p.linkLabel, new RegExp(p.name.replace('Emruz ', ''), 'i'), `${p.name}: link names the product`);
  assert.ok(p.value.length > 20 && p.value.length < 140, `${p.name}: one-line value`);
  if (p.screenshot) {
    assert.ok(p.screenshot.width > 0 && p.screenshot.height > 0, `${p.name}: screenshot has a fixed size`);
    assert.ok(p.screenshot.alt.length > 10, `${p.name}: screenshot alt says what it shows`);
    assert.ok(existsSync(`public${p.screenshot.src}`), `${p.name}: ${p.screenshot.src} exists`);
  }
}
assert.match(home, /loading="lazy"/, 'screenshots load lazily');

// ---------- Prices come from one config ----------
assert.equal(motivPlans[0].plan, 'monthly');
assert.ok(motiv.price.includes(`$${motivPlans[0].usd} a month`), 'Motiv price from the monthly plan');
assert.equal(kitsFromUsd, Math.min(...kitOffers.map((k) => k.prices.once)));
assert.ok(kits.price.includes(`$${kitsFromUsd}`), 'kits price from the cheapest kit');
assert.match(read('src/app/motiv/page.tsx'), /const plans = motivPlans;/, '/motiv uses the shared plans');
assert.doesNotMatch(read('src/app/motiv/page.tsx'), /price: '\$/, '/motiv types no prices of its own');
assert.doesNotMatch(home, /\$\d/, 'home types no prices');

// ---------- Motiv Brain: Coming soon, linked to its page (#114) ----------
assert.equal(brain.href, '/motiv/brain');
assert.equal(brain.comingSoon, true);
assert.equal(brain.slug, 'motiv-brain');
assert.ok(existsSync('src/app/motiv/brain/page.tsx'), 'the Brain page exists');
assert.match(home, /Coming soon/);
assert.match(home, /p\.comingSoon \|\| !p\.href/, 'the card keeps Coming soon while linking to the page');
const form = read('src/components/WaitlistForm.tsx');
assert.match(form, /type="email"/);
assert.match(form, /htmlFor=\{`\$\{id\}-email`\}/, 'the email field has a label');
assert.match(form, /role="status"/, 'the result is announced');
assert.match(form, /name="consent" value="yes" required/, 'consent is a ticked box');
const action = read('src/app/waitlist/actions.ts');
assert.match(action, /waitlistProduct\(/, 'only known products, from the database');
assert.match(action, /rateLimit\(`wait:\$\{email\}`/);
assert.match(action, /rateLimit\(`wait-ip:\$\{ip\}`/);
const wl = read('src/lib/server/waitlist.ts');
assert.match(wl, /signedLink\('waitlist-confirm', row\.id, String\(Date\.now\(\)\)\)/, 'double opt-in email with a signed, timed link');
assert.match(wl, /if \(row\.confirmed_at && !row\.left_at\) \{\n\s+\/\/ Already on the list: only a change to confirm by email/, 'no second join email to a confirmed sign-up, only a change to confirm (#125)');
for (const page of ['src/app/waitlist/confirm/page.tsx', 'src/app/waitlist/leave/page.tsx']) {
  assert.match(read(page), /robots: \{ index: false \}/, `${page} is not indexed`);
}
void FAKES;

// Migration is additive only, so a rollback to the previous deploy still works
const mig = read('netlify/database/migrations/042_waitlist.sql');
assert.match(mig, /create table if not exists waitlist/);
assert.match(mig, /unique \(product, email\)/);
assert.doesNotMatch(mig, /\b(drop|alter|rename)\b/i);

// Privacy: export, erasure and opt-out cover the waitlist
assert.match(read('src/lib/privacy/data.ts'), /key: 'waitlists'/);
assert.match(read('src/lib/server/privacy.ts'), /update waitlist set left_at/);
assert.match(read('src/app/privacy/page.tsx'), /When you join a product waitlist/);

// ---------- Privacy section uses approved Motiv claims only ----------
assert.match(home, /motivPrivacy\(motivLeaseDays\)\.slice\(0, 3\)/);
assert.match(home, /a: privacy\[0\]\.description/);
assert.equal(motivPrivacy(30)[0].title, 'Audio stays on your computer');
assert.match(motivPrivacy(21)[2].description, /offline for up to 21 days/, 'the offline period follows the lease setting');

// ---------- For businesses: one row of links, existing URLs ----------
for (const href of ['/services', '/assessments', '/services/managed-security/compare']) {
  assert.ok(home.includes(`href: '${href}'`), `home links to ${href}`);
  assert.ok(existsSync(`src/app${href}/page.tsx`), `${href} still exists`);
}
const biz = mainNav.find((g) => g.label === 'For businesses');
assert.ok(biz, 'header nav has For businesses');
assert.equal(biz.href, '/services');
for (const href of ['/services/vciso', '/services/grc', '/services/security', '/services/cloud', '/services/data-science', '/services/ai', '/services/managed-security/compare', '/assessments']) {
  assert.ok(biz.children?.some((c) => c.href === href), `For businesses menu keeps ${href}`);
}
assert.ok(!mainNav.some((g) => g.label === 'Services'), 'no second Services menu');
assert.equal(mainNav[0].label, 'Products', 'software first in the nav (#186: one Products menu)');
assert.equal(mainNav[0].overview?.href, '/products', 'Products opens on the overview');
assert.deepEqual(mainNav[0].children?.map((c) => c.href), ['/motiv', '/motiv/brain', '/kits', '/suite', '/products#workbench'], 'every product in the menu, in order');

// ---------- Hero: one action, Try Motiv free, price under it (#141) ----------
const sections0 = home.split('<section').slice(1);
const hero = sections0[0];
assert.match(hero, />Private AI tools that work together</, 'hero headline');
assert.match(hero, /Start with Motiv: it records your meetings on your own computer and turns them into summaries and action items, using a local model or a cloud provider you choose\./);
assert.match(hero, /href="\/motiv\/download"[\s\S]*?>\s*Try Motiv free\s*</, 'the button downloads Motiv');
assert.equal((hero.match(/<Link/g) ?? []).length, 1, 'one link in the hero, no product links');
assert.doesNotMatch(home, /See the products|Compare the products|heroLinks/);
assert.ok(hero.indexOf('Try Motiv free') < hero.indexOf('{motiv.price}'), 'price line under the button');
assert.equal(motiv.price, 'Free to start. Pro from $9 a month.');
assert.equal(motivPlans[0].usd, 9);
// Phones: the download page detects no desktop and says to open it on a computer
const download = read('src/app/motiv/download/page.tsx');
assert.match(download, /Motiv runs on a computer\. Open this page on your Mac or PC/);
assert.match(read('src/lib/motiv-downloads.ts'), /iPhone\|iPad\|iPod\|Android/);

// ---------- Section order: Better together right under the hero (#141) ----------
assert.deepEqual(
  sections0.map((s) => s.match(/aria-labelledby="([^"]+)"/)?.[1]),
  ['hero-heading', 'products-heading', 'together-heading', 'privacy-heading', 'business-heading', 'faq-heading'],
  'source order is the phone order (#181)',
);
// From 1024px, Better together is shown right under the hero again (#141)
assert.match(sections0[1], /^ id="products"[^>]*className="lg:order-2 /);
assert.match(sections0[2], /^ aria-labelledby="together-heading" className="lg:order-1 /);
assert.match(home, /title: 'Motiv Brain will remember it', comingSoon: true/, 'the Brain step is marked');
assert.match(sections0[2], /step\.comingSoon &&[\s\S]*?Coming soon/, 'the Brain step shows Coming soon');

// ---------- Motiv card: Start here; kits wording unchanged (#141) ----------
assert.match(sections0[1], /p\.slug === 'motiv' &&[\s\S]*?>Start here</);
assert.equal(kits.price, `Free Kit to start. Kits from $${kitsFromUsd}, or the Kit Pass for all of them.`, 'Free Kit and Kit Pass named on home (#139)');

// ---------- Nav: Self-Assessment is a text link under For businesses, not a filled button (#141) ----------
const header = read('src/components/Header.tsx');
assert.doesNotMatch(header, /Self-Assessment/, 'no Self-Assessment button in the header, desktop or mobile');
assert.doesNotMatch(header, /href="\/assessments"/);
const self = mainNav.find((g) => g.label === 'For businesses')?.children?.find((c) => c.label === 'Self-Assessment');
assert.equal(self?.href, '/assessments/self');
assert.equal(self?.indent, true, 'listed under Assessments');
assert.ok(existsSync('src/app/assessments/self/page.tsx'));

// ---------- Page shape: one filled button per section, native FAQ, no template leftovers ----------
const sections = home.split('<section').slice(1);
assert.equal(sections.length, 6, 'hero, together, products, privacy, businesses, FAQ');
for (const s of sections) assert.ok((s.match(/bg-primary px-/g) ?? []).length <= 1, 'at most one filled button per section');
assert.match(home, /<ol /, 'Better together is an ordered list');
assert.match(home, /<details /);
assert.match(home, /<summary /);
assert.doesNotMatch(home, /Learn More|Explore Services|Schedule an Assessment/);
assert.doesNotMatch(home, /blur-3xl|animate-pulse|from-primary to-accent/, 'no gradient blobs');

console.log('home tests passed');
