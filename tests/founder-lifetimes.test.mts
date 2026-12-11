// Founder lifetimes (#138): every lifetime stops at its places or after its last day, both
// site settings per offer; prices are compared to the yearly plan, never to a regular lifetime.
// Run: node --conditions=react-server --experimental-strip-types tests/founder-lifetimes.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// Fakes for founder.ts, and extensionless relative imports resolved to .ts
const FAKES: Record<string, string> = {
  './db': `export const state = { n: 0, q: '' }; export const db = () => (strings, ...v) => { state.q = strings.join('?'); return Promise.resolve([{ n: state.n }]); };`,
  './settings': `export const siteSettings = async () => ({ founder: { motiv: { places: 152, until: '2027-12-21' } } });`,
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec in FAKES && ctx.parentURL?.endsWith('/founder.ts')) return { url: `fake:${spec.slice(2)}`, shortCircuit: true };
    if (spec.startsWith('fake:')) return { url: spec, shortCircuit: true };
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
  load(url, ctx, next) {
    if (url.startsWith('fake:')) return { format: 'module', source: FAKES[`./${url.slice(5)}`], shortCircuit: true };
    return next(url, ctx);
  },
});
const founder = await import('../src/lib/server/founder-core.ts');
const { resolveSettings, settingDef } = await import('../src/lib/server/settings-core.ts');
const { lifetimeOpen } = await import('../src/lib/server/kits/sales-core.ts');
const { motivPlans } = await import('../src/content/products.ts');
const { kitOffers } = await import('../src/content/kits.ts');

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const LAST = Date.parse('2027-12-21T23:59:59Z');
const AFTER = Date.parse('2027-12-22T00:00:00Z');
const BEFORE = Date.parse('2027-06-01T12:00:00Z');

// ---------- Defaults: 152 places each, closing 21 December 2027 ----------
assert.equal(founder.FOUNDER_PLACES, 152);
assert.equal(founder.FOUNDER_UNTIL, '2027-12-21');
const s = resolveSettings({});
for (const o of founder.FOUNDER_OFFERS) {
  assert.deepEqual(s.founder[o], { places: 152, until: '2027-12-21' }, `${o} defaults`);
  assert.equal(settingDef(`${o}_lifetime_places`)?.group, 'Founder lifetimes', `${o} places is an admin setting`);
  assert.equal(settingDef(`${o}_lifetime_until`)?.group, 'Founder lifetimes', `${o} last day is an admin setting`);
}
// Admin changes apply without a redeploy: a saved row wins over the default
const saved = resolveSettings({ motiv_lifetime_places: '200', motiv_lifetime_until: '2028-01-31', brain_lifetime_places: '10' });
assert.deepEqual(saved.founder.motiv, { places: 200, until: '2028-01-31' });
assert.deepEqual(saved.founder.brain, { places: 10, until: '2027-12-21' });
assert.deepEqual(resolveSettings({ kits_lifetime_places: '0' }).founder.kits.places, 152, 'out of range falls back');

// ---------- Stops at 152 sold or after the last day, whichever comes first ----------
const t = { places: 152, until: '2027-12-21' };
assert.ok(founder.founderOpen(t, 151, BEFORE), 'the 152nd sale');
assert.ok(!founder.founderOpen(t, 152, BEFORE), 'closed at 152 sold');
assert.ok(founder.founderOpen(t, 0, LAST), 'open through the last day (UTC)');
assert.ok(!founder.founderOpen(t, 0, AFTER), 'closed after 21 December 2027');
assert.ok(!founder.founderOpen({ places: 152, until: null }, 0, BEFORE) && !founder.founderOpen({ places: 152, until: '2027-02-30x' }, 0, BEFORE), 'no valid day, no sale');
assert.equal(founder.founderLeft(152, 160), 0);
// Kits use the same rule
assert.ok(lifetimeOpen('2027-12-21', 151, 152, new Date(BEFORE)) && !lifetimeOpen('2027-12-21', 152, 152, new Date(BEFORE)));
assert.ok(lifetimeOpen('2027-12-21', 0, 152, new Date(LAST)) && !lifetimeOpen('2027-12-21', 0, 152, new Date(AFTER)));
assert.equal(founder.founderDay('2027-12-21'), '21 December 2027');
assert.equal(founder.founderLine(t, 2), 'Founder offer: 150 of 152 places left, until 21 December 2027.');

// ---------- Compared to the yearly plan ----------
const usd = (p: string) => motivPlans.find((x) => x.plan === p)!.usd;
assert.equal(founder.yearsOfYearly(usd('lifetime'), usd('annual')), '3', 'Motiv Pro: about 3 years');
assert.equal(founder.yearsOfYearly(19900, 9900), '2', 'Motiv Brain: about 2 years');
const all = kitOffers.find((k) => k.prices.lifetime)!;
assert.equal(founder.yearsOfYearly(all.prices.lifetime!, all.prices.year), '2.8', 'Kits: about 2.8 years ($699 against $249, #164)');
assert.equal(founder.yearsOfYearly(100, 0), '');

// ---------- Motiv Pro lifetime count and checkout ----------
const fakeDb = await import('fake:db' as string);
const motiv = await import('../src/lib/server/founder.ts');
fakeDb.state.n = 151;
assert.deepEqual(await motiv.motivLifetimeOffer(BEFORE), { places: 152, until: '2027-12-21', open: true, sold: 151, left: 1 });
fakeDb.state.n = 152;
assert.equal((await motiv.motivLifetimeOffer(BEFORE)).open, false, 'Motiv Pro stops at 152');
fakeDb.state.n = 0;
assert.equal((await motiv.motivLifetimeOffer(AFTER)).open, false, 'Motiv Pro stops after the last day');
const q = flat(fakeDb.state.q);
assert.match(q, /plan = 'lifetime'/);
assert.match(q, /not complimentary and stripe_checkout_session is not null/, 'only Stripe sales count; staff grants do not');
assert.doesNotMatch(q, /status/, 'refunded and earlier lifetimes still count, so places never reopen');

const checkout = read('src/app/api/motiv/checkout/route.ts');
const guard = checkout.indexOf("plan === 'lifetime' && !(await motivLifetimeOffer()");
assert.ok(checkout.includes("motivLifetimeOffer().catch((e) => (console.error('motiv lifetime count failed', e), null)))?.open"), 'fails closed when the count cannot be read');
assert.ok(guard > 0 && guard < checkout.indexOf('checkout.sessions.create'), 'checkout refuses a closed lifetime before Stripe');
assert.match(read('src/lib/server/stripe.ts'), /motiv_lifetime_over_cap/, 'staff alerted if concurrent checkouts pass the places');

// ---------- Pages and terms ----------
assert.doesNotMatch(read('src/lib/server/config.ts'), /lifetimeCap/, 'kits cap is no longer in config.ts');
const brain = read('src/app/motiv/brain/page.tsx');
assert.doesNotMatch(brain, /regular_lifetime|founder_cap/, 'no $299 Brain lifetime and no fixed cap on the Brain page');
assert.match(brain, /years of the yearly plan/);
assert.doesNotMatch(read('src/content/brain.ts'), /lower price/);
const motivPage = read('src/app/motiv/page.tsx');
assert.match(motivPage, /places left, until/, 'Motiv page shows places left and the closing date');
assert.match(motivPage, /plan\.plan !== 'lifetime' \|\| founder\?\.open/, 'no lifetime buy button once closed');
assert.match(read('src/app/kits/page.tsx'), /places left, until/);
const terms = flat(read('src/app/terms/page.tsx'));
assert.match(terms, /Every lifetime plan Emruz sells is a founder offer/, 'terms section 3');
assert.match(terms, /stops selling when its places run out or after its closing date, whichever comes first/);
assert.match(terms, /a place is held for you for 9 minutes/, 'terms describe the checkout hold (#125)');
assert.match(terms, /we refund your payment in full\s+automatically/, 'terms describe the refund past the places');
assert.match(terms, /reservations close on the closing date shown on the Motiv Brain page or when the places run out/, 'terms Brain reservation');
assert.match(terms, /beta tester&apos;s lifetime licence is a founder offer/, 'terms beta tester lifetime');

// ---------- Beta tester lifetime is a founder offer too ----------
const offerSrc = read('src/lib/server/launch/offer.ts');
assert.match(offerSrc, /open: betaOfferOpen\(o, now\) && founderOpen\(terms, r\.n, now\)/, 'beta window and founder places and day');
assert.match(flat(offerSrc), /from product_licences where product = \$\{o\.product\} and source = 'beta_offer'/, 'every upgraded beta licence counts, refunded or not');
assert.match(offerSrc, /Math\.min\(window, last\)/, 'buy-by day is the earlier of the window end and the last day');
assert.match(offerSrc, /if \(!\(await betaOfferStatus\(o, now\)\)\.open\) return 0;/, 'no reminder once closed');
assert.match(offerSrc, /beta tester lifetime offer has closed/, 'launch email says it has closed');
assert.match(read('src/lib/server/launch/beta.ts'), /!\(await betaOfferStatus\(o, now\)\)\.open\) return \{ ok: false, reason: 'not_open' \}/, 'checkout refuses a closed beta lifetime');
assert.match(read('src/app/reserve/beta/page.tsx'), /places left/);

console.log('founder lifetimes ok');
