// Home, software first (#113): hero links, product cards, the Motiv Brain waitlist, business links,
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

// ---------- Motiv Brain: Coming soon with a waitlist, never a dead link ----------
assert.equal(brain.href, null);
assert.equal(brain.slug, 'motiv-brain');
assert.match(home, /Coming soon/);
assert.match(home, /<WaitlistForm product=\{p\.slug\}/);
assert.match(home, /p\.href \?\? anchor\(p\.slug\)/, 'hero links Brain to its card until it has a page');
const form = read('src/components/WaitlistForm.tsx');
assert.match(form, /type="email"/);
assert.match(form, /htmlFor=\{`\$\{id\}-email`\}/, 'the email field has a label');
assert.match(form, /role="status"/, 'the result is announced');
const action = read('src/app/waitlist/actions.ts');
assert.match(action, /isWaitlistProduct\(product\)/, 'only known products');
assert.match(action, /rateLimit\(`wait:\$\{email\}`/);
assert.match(action, /rateLimit\(`wait-ip:\$\{ip\}`/);
const wl = read('src/lib/server/waitlist.ts');
assert.match(wl, /'motiv-brain': 'Motiv Brain'/);
assert.match(wl, /\/waitlist\/confirm\?token=/, 'double opt-in email');
assert.match(wl, /if \(row\.confirmed_at && !row\.left_at\) return;/, 'no second email to a confirmed sign-up');
for (const page of ['src/app/waitlist/confirm/page.tsx', 'src/app/waitlist/leave/page.tsx']) {
  assert.match(read(page), /robots: \{ index: false \}/, `${page} is not indexed`);
}

// Server code runs: double opt-in, no repeat email, bad input, rate limits, email failure
{
  type Wl = { queries: string[]; rows: unknown[][]; limits: string[]; allow: boolean; emails: { to: string; subject: string; body: string }[]; failEmail: boolean };
  const st: Wl = { queries: [], rows: [], limits: [], allow: true, emails: [], failEmail: false };
  (globalThis as unknown as { __wl: Wl }).__wl = st;
  const reset = () => Object.assign(st, { queries: [], rows: [], limits: [], allow: true, emails: [], failEmail: false });
  const w = await import('../src/lib/server/waitlist.ts');
  const { joinWaitlistAction } = await import('../src/app/waitlist/actions.ts');
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  const idle = { status: 'idle' as const };

  assert.equal(w.isWaitlistProduct('motiv-brain'), true);
  assert.equal(w.isWaitlistProduct('__proto__'), false);
  assert.equal(w.isWaitlistProduct('motiv'), false);

  // New sign-up: one confirmation email with confirm and leave links
  reset();
  st.rows.push([{ token: 'tok1', confirmed_at: null, left_at: null }]);
  assert.deepEqual(await joinWaitlistAction(idle, fd({ product: 'motiv-brain', email: ' Ann@Example.com ' })), { status: 'check' });
  assert.deepEqual(st.limits, ['wait:ann@example.com', 'wait-ip:203.0.113.9']);
  assert.equal(st.emails.length, 1);
  assert.equal(st.emails[0].to, 'ann@example.com');
  assert.match(st.emails[0].subject, /Motiv Brain/);
  assert.match(st.emails[0].body, /https:\/\/emruz\.test\/waitlist\/confirm\?token=tok1/);
  assert.match(st.emails[0].body, /https:\/\/emruz\.test\/waitlist\/leave\?token=tok1/);
  assert.match(st.queries[0], /insert into waitlist \(product, email, token\)/);

  // Already confirmed: no second email; left earlier: asked to confirm again
  reset();
  st.rows.push([{ token: 'tok1', confirmed_at: new Date(), left_at: null }]);
  await w.joinWaitlist('motiv-brain', 'ann@example.com');
  assert.equal(st.emails.length, 0);
  reset();
  st.rows.push([{ token: 'tok1', confirmed_at: new Date(), left_at: new Date() }]);
  await w.joinWaitlist('motiv-brain', 'ann@example.com');
  assert.equal(st.emails.length, 1);

  // Bad input never reaches the database
  for (const bad of [{ product: 'motiv-brain', email: 'nope' }, { product: 'other', email: 'a@b.co' }, { product: 'motiv-brain', email: `${'a'.repeat(250)}@b.co` }]) {
    reset();
    assert.deepEqual(await joinWaitlistAction(idle, fd(bad)), { status: 'invalid' }, JSON.stringify(bad).slice(0, 60));
    assert.equal(st.queries.length + st.limits.length, 0);
  }
  // Spam trap: looks like success, does nothing
  reset();
  assert.deepEqual(await joinWaitlistAction(idle, fd({ product: 'motiv-brain', email: 'a@b.co', website: 'x' })), { status: 'check' });
  assert.equal(st.queries.length + st.emails.length, 0);
  // Rate limited
  reset();
  st.allow = false;
  assert.deepEqual(await joinWaitlistAction(idle, fd({ product: 'motiv-brain', email: 'a@b.co' })), { status: 'limited' });
  assert.equal(st.queries.length, 0);
  // Email down
  reset();
  st.failEmail = true;
  st.rows.push([{ token: 't', confirmed_at: null, left_at: null }]);
  const err = console.error;
  console.error = () => {};
  assert.deepEqual(await joinWaitlistAction(idle, fd({ product: 'motiv-brain', email: 'a@b.co' })), { status: 'error' });
  console.error = err;

  // Confirm and leave: product name for a good token, null for a bad one
  reset();
  st.rows.push([{ product: 'motiv-brain' }], []);
  assert.equal(await w.confirmWaitlist('tok1'), 'Motiv Brain');
  assert.equal(await w.confirmWaitlist('bad'), null);
  st.rows.push([{ product: 'motiv-brain' }], []);
  assert.equal(await w.leaveWaitlist('tok1'), 'Motiv Brain');
  assert.equal(await w.leaveWaitlist('bad'), null);
  assert.match(st.queries[0], /update waitlist set confirmed_at = now\(\), left_at = null where token = \?/);
  assert.match(st.queries[2], /update waitlist set left_at = coalesce\(left_at, now\(\)\) where token = \?/);
}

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
assert.match(home, /motivPrivacy\.slice\(0, 3\)/);
assert.match(home, /a: motivPrivacy\[0\]\.description/);
assert.equal(motivPrivacy[0].title, 'Audio stays on your computer');

// ---------- For businesses: one row of links, existing URLs ----------
for (const href of ['/services', '/assessments', '/products/compare']) {
  assert.ok(home.includes(`href: '${href}'`), `home links to ${href}`);
  assert.ok(existsSync(`src/app${href}/page.tsx`), `${href} still exists`);
}
const biz = mainNav.find((g) => g.label === 'For businesses');
assert.ok(biz, 'header nav has For businesses');
assert.equal(biz.href, '/services');
for (const href of ['/services/vciso', '/services/grc', '/services/security', '/services/cloud', '/services/data-science', '/services/ai', '/products/compare', '/assessments']) {
  assert.ok(biz.children?.some((c) => c.href === href), `For businesses menu keeps ${href}`);
}
assert.ok(!mainNav.some((g) => g.label === 'Services'), 'no second Services menu');
assert.deepEqual(mainNav.slice(0, 2).map((g) => g.label), ['Motiv', 'Kits'], 'software first in the nav');

// ---------- Page shape: one filled button per section, native FAQ, no template leftovers ----------
const sections = home.split('<section').slice(1);
assert.equal(sections.length, 6, 'hero, products, together, privacy, businesses, FAQ');
for (const s of sections) assert.ok((s.match(/bg-primary px-/g) ?? []).length <= 1, 'at most one filled button per section');
assert.match(home, /<ol /, 'Better together is an ordered list');
assert.match(home, /<details /);
assert.match(home, /<summary /);
assert.doesNotMatch(home, /Learn More|Explore Services|Schedule an Assessment/);
assert.doesNotMatch(home, /blur-3xl|animate-pulse|from-primary to-accent/, 'no gradient blobs');

console.log('home tests passed');
