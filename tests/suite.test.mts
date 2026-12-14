// Emruz Suite (#140): Motiv Pro, Motiv Brain and Kit Pass in one purchase.
// Run: node --conditions=react-server --experimental-strip-types tests/suite.test.mts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import module from 'node:module';

module.registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) {
      try { return next(`${spec}.ts`, ctx); } catch { /* fall through */ }
    }
    return next(spec, ctx);
  },
});

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
process.env.MOTIV_LICENSE_PRIVATE_KEY = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
process.env.MOTIV_LICENSE_KID = 'ktest';

const core = await import('../src/lib/server/suite-core.ts');
const { issueLease, entitlementProblem } = await import('../src/lib/server/licensing.ts');
const { canBuy } = await import('../src/lib/server/kits/sales-core.ts');
const { resolveSettings, settingDef } = await import('../src/lib/server/settings-core.ts');
const { FOUNDER_OFFERS } = await import('../src/lib/server/founder-core.ts');
const content = await import('../src/content/suite.ts');

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const DAY = 24 * 3600 * 1000;
const now = Date.parse('2027-03-01T12:00:00Z');
const terms = { leaseDays: 30, pastDueGraceDays: 7 };

// ---------- Prices: $29 a month, $279 a year, $799 founder lifetime ----------
assert.deepEqual(core.SUITE_PRICES, { monthly: 29, annual: 279, lifetime: 799 });
assert.deepEqual({ ...content.SUITE_USD }, { ...core.SUITE_PRICES }, 'page prices match the checkout check');
assert.equal(core.suiteLookupKey('monthly'), 'suite_monthly');
assert.equal(core.suiteLookupKey('annual'), 'suite_annual');
assert.equal(core.SUITE_FOUNDER_KEY, 'suite_founder_lifetime');
// Bought separately after #164: Pro $9 + Brain $9 + Kit Pass $25, and so on
assert.deepEqual(content.separateUsd, { monthly: 43, annual: 447, lifetime: 1197 });
for (const p of ['monthly', 'annual', 'lifetime'] as const) assert.ok(core.SUITE_PRICES[p] < content.separateUsd[p], `${p} costs less than buying separately`);
const mig = read('netlify/database/migrations/050_emruz_suite.sql');
assert.match(mig, /'emruz-suite', 'suite_founder_lifetime', 79900, 152, 2900, 27900/, 'founder offer row matches the prices');

const price = (over: Partial<Parameters<typeof core.suitePriceProblem>[1]> = {}) =>
  ({ active: true, type: 'recurring', currency: 'usd', unit_amount: 2900, recurring: { interval: 'month', interval_count: 1 }, ...over });
assert.equal(core.suitePriceProblem('monthly', price()), null);
assert.equal(core.suitePriceProblem('annual', price({ unit_amount: 27900, recurring: { interval: 'year' } })), null);
assert.match(core.suitePriceProblem('monthly', price({ unit_amount: 2500 }))!, /\$29/, 'wrong amount turns checkout off');
assert.match(core.suitePriceProblem('annual', price())!, /every year/);
assert.match(core.suitePriceProblem('monthly', price({ active: false }))!, /archived/);
assert.match(core.suitePriceProblem('monthly', price({ currency: 'eur' }))!, /USD/);
assert.ok(core.isSuiteCheckoutPlan('monthly') && core.isSuiteCheckoutPlan('annual'));
assert.ok(!core.isSuiteCheckoutPlan('lifetime'), 'the lifetime is a reservation, never a checkout');

// ---------- One lease with Pro and Brain; current Motiv builds still validate it ----------
const row = {
  id: 'sub-row', subscription_id: 'MOTIV-7K2M-QX9R-4HTP-W3ND', account_id: 'acct', customer_email: 'a@example.com',
  plan: 'annual', status: 'active', period_end: new Date(now + 200 * DAY), cancel_at_period_end: false, past_due_since: null, seats: 2, edition: 'suite',
} as Parameters<typeof issueLease>[0];
const decode = (t: string) => {
  const [prefix, kid, body, sig] = t.split('.');
  assert.equal(prefix, 'MOTIV2', 'same lease prefix');
  assert.equal(kid, 'ktest');
  const json = Buffer.from(body, 'base64url');
  assert.ok(crypto.verify(null, json, publicKey, Buffer.from(sig, 'base64url')), 'signature verifies');
  return JSON.parse(json.toString('utf8'));
};
const suiteLease = decode(issueLease(row, 'device-1', terms, now));
const proLease = decode(issueLease({ ...row, edition: 'pro' }, 'device-1', terms, now));
const oldRow = { ...row } as Record<string, unknown>;
delete oldRow.edition;
const oldLease = decode(issueLease(oldRow as typeof row, 'device-1', terms, now));
assert.ok(suiteLease.features.includes('brain'), 'suite lease unlocks Brain');
assert.ok(!proLease.features.includes('brain') && !oldLease.features.includes('brain'), 'Motiv Pro lease does not');
for (const f of proLease.features) assert.ok(suiteLease.features.includes(f), `suite keeps Pro feature ${f}`);
assert.deepEqual(Object.keys(suiteLease).sort(), Object.keys(proLease).sort(), 'no new lease fields');
assert.equal(suiteLease.v, 2);
assert.equal(suiteLease.plan, 'annual', 'plan names unchanged (monthly, annual, lifetime)');
const vectors = JSON.parse(read('tests/motiv-test-vectors.json'));
const vectorKeys = Object.keys((vectors.cases ?? vectors)[0]?.payload ?? {}).sort();
if (vectorKeys.length) for (const k of vectorKeys) assert.ok(k in suiteLease, `lease field ${k} as in the shared test vectors`);
assert.deepEqual(core.leaseFeatures('suite', ['a']), ['a', 'brain']);
assert.deepEqual(core.leaseFeatures('pro', ['a']), ['a']);

// ---------- Kits follow the suite: granted while it grants a lease, ended with it ----------
const kitsFor = (r: typeof row) => core.suiteKitEntitlements([{ plan: r.plan, entitled: !entitlementProblem(r, terms, now) }]);
assert.deepEqual(kitsFor(row), [{ pack: 'all', throughRef: null, kind: 'subscription' }], 'a paid suite grants every pack');
assert.deepEqual(kitsFor({ ...row, plan: 'lifetime', period_end: null }), [{ pack: 'all', throughRef: null, kind: 'lifetime' }], 'founder lifetime grants the kits lifetime');
assert.deepEqual(kitsFor({ ...row, status: 'canceled', period_end: new Date(now + 3 * DAY) }), kitsFor(row), 'cancelled keeps the kits to the end of the paid period');
assert.deepEqual(kitsFor({ ...row, status: 'canceled', period_end: new Date(now - DAY) }), [], 'cancelled and ended: no kits');
assert.deepEqual(kitsFor({ ...row, status: 'revoked' }), [], 'refund or chargeback (revoked): no kits');
assert.deepEqual(kitsFor({ ...row, status: 'past_due', past_due_since: new Date(now - 30 * DAY) }), [], 'past due beyond grace: no kits');
assert.deepEqual(core.suiteKitEntitlements([]), []);
assert.deepEqual(core.suiteKitEntitlements([{ plan: 'annual', entitled: true }, { plan: 'lifetime', entitled: true }])[0].kind, 'lifetime');
// A suite owner already holds every kit, so the kits checkout refuses another Kit Pass or kit
const ents = core.suiteKitEntitlements([{ plan: 'monthly', entitled: true }]);
assert.deepEqual(canBuy('all', 'year', ents, 'v2027.1.1', ['release']), { ok: false, reason: 'owned' });
assert.deepEqual(canBuy('release', 'once', ents, 'v2027.1.1', ['release']), { ok: false, reason: 'owned' });

// A Customer Portal switch between a Motiv Pro and a suite price moves the edition
assert.equal(core.editionForPrice('suite_annual'), 'suite');
assert.equal(core.editionForPrice('motiv_monthly'), 'pro', 'a suite switched to Pro stops granting Brain and the kits');
assert.equal(core.editionForPrice('kits_all_month'), null);
assert.equal(core.editionForPrice(null), null);
assert.match(read('src/lib/server/stripe.ts'), /edition = coalesce\(\$\{edition\}, edition\)/);

// ---------- Settings: founder places and last day, sales switch off by default ----------
assert.ok((FOUNDER_OFFERS as readonly string[]).includes('suite'));
const s = resolveSettings({});
assert.deepEqual(s.founder.suite, { places: 152, until: '2027-12-21' });
assert.equal(s.suiteSalesOpen, false, 'monthly and yearly are off until Brain is released');
assert.equal(resolveSettings({ suite_sales_open: 'true' }).suiteSalesOpen, true);
assert.equal(settingDef('suite_sales_open')?.group, 'Emruz Suite');
assert.match(read('src/app/admin/settings/page.tsx'), /'Emruz Suite'/, 'admin shows the Emruz Suite group');

// ---------- Wiring ----------
const stripeTs = read('src/lib/server/stripe.ts');
assert.match(stripeTs, /product !== 'motiv' && product !== 'suite'/, 'suite checkouts create a subscription');
assert.match(stripeTs, /stripe_checkout_session, edition\)/, 'stored as edition suite');
assert.match(stripeTs, /select id, customer_email, plan, stripe_subscription_id, edition from subscriptions/, 'refunds revoke the suite like Motiv Pro');
const checkout = read('src/app/api/suite/checkout/route.ts');
assert.match(checkout, /suiteSalesOpen/);
assert.match(checkout, /isSuiteCheckoutPlan\(plan\)/);
assert.match(checkout, /signin\?next=%2Fsuite/, 'sign-in required: the kits belong to an account');
assert.match(checkout, /hasLiveSuite/, 'not sold twice to one account');
assert.match(checkout, /metadata: \{ product: 'suite', plan \}/);
assert.match(checkout, /subscription_data: \{ metadata: \{ product: 'suite', plan \} \}/);
const store = read('src/lib/server/kits/store.ts');
assert.match(store, /suiteKitsFor\(accountId\),\n  \]\);/, 'MCP entitlements include the suite');
assert.match(store, /e\.kind === 'lifetime'\)\) return null;/, 'suite lifetime has the connected-app limit');
const offer = read('src/lib/server/launch/offer.ts');
assert.match(offer, /\[SUITE_PRODUCT\]: 'suite'/, 'founder reservation uses the suite settings');
assert.match(offer, /if \(r\.product === SUITE_PRODUCT\) return grantSuiteLifetime/, 'paid founder gets a suite subscription, not a key');
assert.match(offer, /not exists \(select 1 from subscriptions s where s\.reservation_id = r\.id\)/, 'a failed grant is retried by the launch job');
assert.match(offer, /revokeSuiteForInvoice\(invoiceId, category\)/, 'a refund through the founder invoice revokes the suite');
const suiteTs = read('src/lib/server/suite.ts');
assert.match(suiteTs, /on conflict \(reservation_id\) do nothing/, 'one subscription per reservation');
assert.match(read('src/lib/server/founder.ts'), /edition = 'pro'/, 'suite lifetimes are not counted as Motiv Pro lifetimes');

// ---------- Migration keeps the previous deploy working ----------
assert.match(mig, /add column if not exists edition text not null default 'pro'/);
assert.match(mig, /reservation_id uuid unique/);
assert.doesNotMatch(mig, /drop |rename /i, 'nothing dropped or renamed');
assert.match(mig, /'emruz-suite', 'Emruz Suite'/);

// ---------- Page and terms ----------
const page = flat(read('src/app/suite/page.tsx'));
assert.match(page, /SUITE_INCLUDES/, 'the name is followed by what is included');
assert.equal(core.SUITE_INCLUDES, 'Motiv Pro, Motiv Brain, Kit Pass');
assert.match(flat(JSON.stringify(content.suiteIncludes)), /Not released yet/, 'says Brain is not released yet');
assert.match(page, /onSale &&/, 'monthly and yearly only once on sale');
assert.match(page, /name="product" value=\{SUITE_PRODUCT\}/, 'founder reservation');
const tos = flat(read('src/app/terms/page.tsx'));
assert.match(tos, /<h2 id="suite">6\. Emruz Suite<\/h2>/);
for (const t of ['$29 per month', '$279 per year', '$799 once', 'Renewals and cancelling', 'Refunds.', 'Founder lifetime.', 'End of service.']) assert.ok(tos.includes(t), `terms: ${t}`);
assert.match(read('src/components/Footer.tsx'), /href: '\/suite'/);

console.log('suite tests passed');

// ---------- One suite per account at the webhook (Ship B security review) ----------
{
  const s = flat(read('src/lib/server/stripe.ts'));
  assert.match(s, /edition === 'suite' && stripeSub && accountId && !\(await checkoutRecorded\(session\.id\)\)/, 'duplicate check skips a retried webhook');
  assert.match(s, /if \(await hasLiveSuite\(accountId\)\) \{ await refundDuplicateSuite\(session, stripeSub, email, accountId\); return; \}/, 'second suite is not recorded');
  assert.ok(s.indexOf('refundDuplicateSuite(session') < s.indexOf('insert into subscriptions (subscription_id, account_id, customer_email, plan, status, period_end, seats, stripe_customer_id'), 'checked before the insert');
  assert.match(s, /subscriptions\.cancel\(stripeSub\)/);
  assert.match(s, /idempotencyKey: `suite-duplicate-\$\{session\.id\}`/, 'refund is idempotent');
  assert.match(s, /logEvent\('suite_duplicate_refunded'/);
}
