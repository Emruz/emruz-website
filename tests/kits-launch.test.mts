// Kits launch conditions (#71): purchase triggers, accounts outside Emruz, sales metrics,
// the 90-day review against the kill lines, and the /kits page structure.
// Run: node --conditions=react-server --experimental-strip-types tests/kits-launch.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isDay, isInternalEmail, isPurchaseTrigger, KILL_LINES, launchReview, parseOffer, PURCHASE_TRIGGERS, releaseCyclesSince, salesMetrics,
  stripeTriggerValue, triggerField, triggerFromSession, triggerLabel, TRIGGER_FIELD_KEY, type PurchaseRow,
} from '../src/lib/server/kits/launch-core.ts';
import { subscriptionType } from '../src/lib/server/kits/sales-core.ts';
import { BUNDLE_PACK, buyLabel, kitOffers, kitResults, kitsConnect, LEAD_PACK } from '../src/content/kits.ts';

// ---------- Triggers ----------
assert.deepEqual(PURCHASE_TRIGGERS.map((t) => t.id), ['launch', 'customer_request', 'pricing_fundraise', 'incident', 'technical_decision', 'other']);
assert.equal(triggerLabel('technical_decision'), 'A big technical or architecture decision', 'Product Kit buyers have a fitting answer (#85)');
for (const t of PURCHASE_TRIGGERS) {
  assert.ok(isPurchaseTrigger(t.id));
  assert.match(t.id, /^[a-z_]{1,40}$/, 'fits the migration 024 check');
}
assert.ok(!isPurchaseTrigger('') && !isPurchaseTrigger('Launch') && !isPurchaseTrigger(undefined) && !isPurchaseTrigger('__proto__'));
assert.equal(triggerLabel(null), 'Not recorded');
assert.equal(triggerLabel('gone'), 'Not recorded');

// ---------- Offers from the buy form ----------
assert.deepEqual(parseOffer('release:once', '', ''), { pack: 'release', plan: 'once' });
assert.deepEqual(parseOffer('all:lifetime', '', ''), { pack: 'all', plan: 'lifetime' });
assert.deepEqual(parseOffer('', 'founder', 'month'), { pack: 'founder', plan: 'month' }, 'pack and plan fields still work');
assert.deepEqual(parseOffer('Release:once', 'x', 'y'), { pack: 'x', plan: 'y' }, 'malformed offer is ignored');
assert.deepEqual(parseOffer('release:once:extra', 'x', 'y'), { pack: 'x', plan: 'y' });

// ---------- Subscription type ----------
assert.equal(subscriptionType('month'), 'monthly');
assert.equal(subscriptionType('year'), 'annual');
assert.equal(subscriptionType('once'), null);
assert.equal(subscriptionType('lifetime'), null);

// ---------- Outside Emruz ----------
const admins = ['owner@gmail.com'];
assert.ok(isInternalEmail('shahin@emruz.com', admins));
assert.ok(isInternalEmail(' Team@Emruz.com ', admins));
assert.ok(isInternalEmail('a@mail.emruz.com', admins), 'subdomain');
assert.ok(isInternalEmail('Owner@Gmail.com', admins), 'admin');
assert.ok(!isInternalEmail('buyer@notemruz.com', admins), 'look-alike domain is a customer');
assert.ok(!isInternalEmail('emruz.com@acme.io', admins));
assert.ok(!isInternalEmail('buyer@acme.io', admins));

// ---------- Sales metrics ----------
const internal = (e: string) => isInternalEmail(e, admins);
const row = (accountId: string, email: string, pack: string, plan: string | null, trigger: string | null, active = true): PurchaseRow => ({ accountId, email, pack, plan, trigger, active });
const purchases = [
  row('a', 'a@acme.io', 'release', 'once', 'launch'),
  row('a', 'a@acme.io', 'founder', 'monthly', 'customer_request'), // one account, two kits: counted once as paying
  row('b', 'b@beta.io', 'release', 'once', 'launch'),
  row('c', 'c@gamma.io', 'all', 'lifetime', null),
  row('d', 'd@delta.io', 'release', 'annual', 'incident', false), // refunded: not paying, trigger still counts
  row('e', 'e@emruz.com', 'release', 'once', 'launch'), // staff test purchase
  row('f', 'owner@gmail.com', 'all', 'annual', 'other'), // admin
  row('g', 'g@eps.io', 'marketing', 'once', 'bogus'),
];
const mcp = [
  { accountId: 'a', email: 'a@acme.io' },
  { accountId: 'b', email: 'b@beta.io' },
  { accountId: 'x', email: 'x@free.io' },
  { accountId: 'y', email: 'y@free.io' },
  { accountId: 'e', email: 'e@emruz.com' },
];
const m = salesMetrics(purchases, mcp, internal);
assert.equal(m.payingAccounts, 4, 'a, b, c, g');
assert.deepEqual(m.byKit, [
  { pack: 'release', plan: 'once', accounts: 2 },
  { pack: 'all', plan: 'lifetime', accounts: 1 },
  { pack: 'founder', plan: 'monthly', accounts: 1 },
  { pack: 'marketing', plan: 'once', accounts: 1 },
]);
assert.equal(m.mcpAccounts, 4, 'staff MCP account left out');
assert.equal(m.mcpPaying, 2);
assert.equal(m.conversion, 50);
assert.deepEqual(m.triggers, [
  { id: 'launch', count: 2 },
  { id: null, count: 2 }, // none recorded, and an unknown value
  { id: 'customer_request', count: 1 },
  { id: 'incident', count: 1 },
]);
const empty = salesMetrics([], [], internal);
assert.equal(empty.payingAccounts, 0);
assert.equal(empty.conversion, null);
assert.deepEqual(empty.triggers, []);

// ---------- Release cycles ----------
assert.equal(releaseCyclesSince('2026-12-01', ['v2026.12.1', 'v2026.12.2']), 0, 'the launch month is not a cycle');
assert.equal(releaseCyclesSince('2026-12-01', ['v2027.01.1', 'v2027.01.3', 'v2026.12.1']), 1, 'one month with releases');
assert.equal(releaseCyclesSince('2026-12-15', ['v2027.2.1', 'v2027.01.1', 'v2026.11.9']), 2);
assert.equal(releaseCyclesSince('2026-12-15', ['junk', 'v2027.03']), 0);
assert.equal(releaseCyclesSince('soon', ['v2027.01.1']), 0);

// ---------- Launch date, set on /admin/kits ----------
assert.ok(isDay('2026-12-01') && isDay('2028-02-29'));
for (const bad of ['2026-02-30', '2027-02-29', '2026-13-01', '2026-12-1', '12/01/2026', '', null, 20261201]) assert.ok(!isDay(bad), String(bad));
assert.match(actions0(), /export async function setLaunchDate\(form: FormData\) \{\n  const actor = await admin\(\);/, 'admin only');
assert.match(actions0(), /if \(!isDay\(day\)\) back\(/);
assert.doesNotMatch(readFileSync('src/lib/server/config.ts', 'utf8'), /KITS_LAUNCH_DATE/, 'no environment variable');
assert.match(readFileSync('netlify/database/migrations/026_kit_settings.sql', 'utf8'), /create table if not exists kit_settings/);
function actions0() { return readFileSync('src/app/admin/kits/actions.ts', 'utf8'); }

// ---------- 90-day review ----------
const launch = '2026-12-01';
assert.equal(launchReview(null, 0, 0, new Date()), null);
assert.equal(launchReview('12/01/2026', 0, 0, new Date()), null);
assert.equal(launchReview('2026-02-30x', 0, 0, new Date()), null);
{
  const r = launchReview(launch, 5, 0, new Date('2026-12-11T12:00:00Z'))!;
  assert.equal(r.reviewOn, '2027-03-01');
  assert.equal(r.daysLeft, 80);
  assert.equal(r.review, 'pending');
  assert.equal(r.cycleLine, 'pending');
}
{
  const r = launchReview(launch, KILL_LINES.review - 1, 1, new Date('2027-03-01T00:00:00Z'))!;
  assert.equal(r.daysLeft, 0);
  assert.equal(r.review, 'missed', 'under 20 at 90 days');
  assert.equal(r.cycleLine, 'pending', 'only one release cycle');
}
assert.equal(launchReview(launch, KILL_LINES.review, 0, new Date('2027-04-01'))!.review, 'met');
assert.equal(launchReview(launch, KILL_LINES.review, 0, new Date('2026-12-02'))!.review, 'met', 'met early');
assert.equal(launchReview(launch, KILL_LINES.cycles - 1, 2, new Date('2027-04-01'))!.cycleLine, 'missed', 'under 25 after two cycles');
assert.equal(launchReview(launch, KILL_LINES.cycles, 2, new Date('2027-04-01'))!.cycleLine, 'met');

// ---------- /kits leads with the Release Kit ----------
assert.equal(LEAD_PACK, 'release');
assert.ok(kitOffers.some((o) => o.pack === LEAD_PACK));
assert.ok(kitOffers.some((o) => o.pack === BUNDLE_PACK), 'the all-kits bundle stays');
assert.deepEqual(kitOffers.map((o) => o.pack), ['release', 'founder', 'marketing', 'product', 'all'], 'Product Kit is an add-on after Founder and Marketing (#81)');
assert.ok(kitOffers.find((o) => o.pack === BUNDLE_PACK)!.covers.includes('Release, Founder, Marketing and Product Kits'), 'bundle names all four kits');
// Every pack and the bundle has its logo from emruz-kits assets/packs, with nothing active in it (#81)
for (const o of kitOffers) {
  const svg = readFileSync(`public/kits/${o.pack}.svg`, 'utf8');
  assert.match(svg, /^<svg[\s>]/, `${o.pack} logo is an SVG`);
  assert.doesNotMatch(svg, /<script|<foreignObject|\son[a-z]+=|(?:xlink:)?href=["'](?!#)/i, `${o.pack} logo has no scripts or external references`);
  assert.doesNotMatch(svg, /c2pa|<metadata/i, `${o.pack} logo carries no embedded metadata or provenance record`);
}
const page = readFileSync('src/app/kits/page.tsx', 'utf8');
// Start free is the one filled primary; the h1 names all the kits (#115)
assert.match(page, /title=\{KITS_NAME\}/, 'h1 from the kits name, easy to change');
assert.match(page, /primaryCta=\{\{ label: 'Start free', href: '#connect' \}\}/);
assert.doesNotMatch(page, /primaryCta=\{[^}]*See prices/, 'See prices is not the primary');
assert.match(page, /id="overview"[\s\S]*Start free[\s\S]*id="how"/, 'start free in the banner');
assert.doesNotMatch(page.slice(page.indexOf('id="overview"'), page.indexOf('id="how"')), /BuyButton|lifetime/, 'no second all-kits offer in the banner');
assert.match(page, /\{FREE_KIT_SUMMARY\} Each kit below lists its free skills\./, 'the banner card is the Free Kit (#139)');
// One all-kits card: lifetime and this release side by side, each with its difference
assert.match(page, /lifetime=\{o\.pack === BUNDLE_PACK \? lifetime : null\}/, 'lifetime only on the all-kits card');
assert.match(page, /Every release of every pack while Emruz offers the kits\./);
assert.match(page, /\{lifetimeTerms\(lifetime\.apps\)\.map/, 'the lifetime terms on the card, before checkout (#164)');
assert.match(page, /subscribe to get later ones/, 'buy once points to subscribing for later releases (#164)');
assert.doesNotMatch(page, /prices\.upgrade|plan="upgrade"/, 'no upgrade plan (#164)');
// Named buttons: no bare Buy or Subscribe, no aria-label overriding the visible name
assert.match(page, /\{buyLabel\(offer, plan\)\}/);
assert.doesNotMatch(page, /label="(Buy|Subscribe|Upgrade)"/);
assert.doesNotMatch(page.slice(page.indexOf('function BuyButton'), page.indexOf('const BUY_FORM')), /aria-label/);
{
  const plans = ['once', 'month', 'year'] as const;
  const names = kitOffers.flatMap((o) => plans.map((p) => buyLabel(o, p)));
  names.push(buyLabel(kitOffers.find((o) => o.pack === BUNDLE_PACK)!, 'lifetime'));
  assert.equal(new Set(names).size, names.length, 'every buy and subscribe control has a unique name');
  assert.equal(buyLabel(kitOffers[0], 'once'), 'Buy Release Kit');
  assert.equal(buyLabel(kitOffers.find((o) => o.pack === 'founder')!, 'month'), 'Subscribe to Founder Kit monthly');
  for (const n of names) assert.doesNotMatch(n, /^(Buy|Subscribe|Upgrade)$/);
}
// Connect guide per app, with copy buttons that confirm
assert.match(page, /id="connect"[\s\S]*<ConnectGuide siteUrl=\{SITE_URL\} \/>/);
{
  const guide = readFileSync('src/components/ConnectGuide.tsx', 'utf8');
  for (const app of ['Claude desktop app or claude.ai', 'Claude Code', 'Other MCP apps']) assert.ok(guide.includes(app), `guide for ${app}`);
  assert.equal((guide.match(/<CopyField /g) ?? []).length, 3, 'a copy button in each guide');
  const c = kitsConnect('https://emruz.test');
  assert.equal(c.url, 'https://emruz.test/api/mcp');
  assert.equal(c.claudeCode, 'claude mcp add --transport http emruz-kits https://emruz.test/api/mcp');
  const copy = readFileSync('src/components/CopyField.tsx', 'utf8');
  assert.match(copy, /^'use client';/);
  assert.match(copy, /role="status" aria-live="polite"/, 'copying is announced');
  assert.match(copy, /'Copied'/, 'the button confirms');
  assert.match(copy, /min-h-11/);
  assert.match(readFileSync('src/app/kits/thanks/page.tsx', 'utf8'), /<ConnectGuide /, 'same guide after buying');
}
// Motiv and Motiv Brain block, the same on /motiv
assert.match(page, /<WorksWith current="kits" \/>/);
assert.match(readFileSync('src/app/motiv/page.tsx', 'utf8'), /<WorksWith current="motiv" \/>/);
// 44px sub-navigation
assert.match(readFileSync('src/components/DetailHeader.tsx', 'utf8'), /chip-link inline-flex min-h-11/);
assert.match(page, /<form id=\{BUY_FORM\}/);
assert.match(page, /form=\{BUY_FORM\}/);
assert.match(page, /md:grid-cols-2 gap-6">\{kits\.map\(\(o\) => card\(o, o === lead\)\)\}/, 'four kits two by two, Release highlighted');
assert.deepEqual(kitOffers.filter((o) => o.pack !== BUNDLE_PACK).map((o) => o.pack)[0], LEAD_PACK, 'Release first');
assert.match(page, /kits\.map[\s\S]*id="bundle"[\s\S]*card\(bundle, false, true\)/, 'bundle full width after the four kits');
assert.doesNotMatch(page, /name="trigger"/, 'no question on /kits: Stripe Checkout asks it (#86)');
assert.match(page, /name="offer"/);
assert.match(page, /href="\/kits\/security"/);
assert.match(page, /id="overview"/, 'overview band like the Motiv page');
assert.match(page, /The \{FREE_KIT_NAME\} is 2 to 3 skills from every kit/, 'Free to start says which skills are free (#139)');
assert.match(page, /kitResults\.length > 0 &&/, 'results hidden until there are published results');

// Results: no placeholder claims. Each one links to where the customer published it.
for (const r of kitResults) {
  assert.ok(r.customer.trim() && r.outcome.trim(), 'customer and outcome');
  assert.ok(kitOffers.some((o) => o.pack === r.pack), `${r.customer}: known kit`);
  assert.equal(new URL(r.source).protocol, 'https:', `${r.customer}: published source`);
  assert.doesNotMatch(`${r.customer} ${r.outcome}`, /lorem|placeholder|tbd|example|acme/i, `${r.customer}: not a placeholder`);
}

// ---------- Security statement ----------
const security = readFileSync('src/app/kits/security/page.tsx', 'utf8');
for (const topic of ['OAuth 2.1', 'PKCE', 'read-only', 'ACCESS_TTL_SECONDS', 'REFRESH_TTL_SECONDS', 'What is stored', 'Audit log', 'LIMITS.', 'Hosting']) {
  assert.ok(security.includes(topic), `security statement covers ${topic}`);
}
assert.match(readFileSync('src/app/oauth/authorize/Consent.tsx', 'utf8'), /href="\/kits\/security"/, 'linked from the consent page');
assert.match(readFileSync('src/app/sitemap.ts', 'utf8'), /\/kits\/security`/);

// ---------- Excluded emails, managed on /admin/kits ----------
const actions = readFileSync('src/app/admin/kits/actions.ts', 'utf8');
for (const fn of ['excludeEmail', 'includeEmail']) {
  assert.match(actions, new RegExp(`export async function ${fn}\\(form: FormData\\) \\{\\n  const actor = await admin\\(\\);`), `${fn} checks for an admin first`);
}
assert.match(actions, /insert into kit_excluded_emails/);
assert.match(actions, /delete from kit_excluded_emails where email = \$\{email\}/);
assert.match(readFileSync('src/lib/server/kits/launch.ts', 'utf8'), /\[\.\.\.adminEmails\(\), \.\.\.excluded\.map/, 'excluded emails are left out with admins');
assert.ok(isInternalEmail('Family@Gmail.com', ['family@gmail.com']), 'an excluded email is left out whatever its case');
assert.match(readFileSync('netlify/database/migrations/025_kit_excluded_emails.sql', 'utf8'), /create table if not exists kit_excluded_emails/);

// ---------- Checkout and webhook keep the trigger ----------
const checkout = readFileSync('src/app/api/kits/checkout/route.ts', 'utf8');
assert.match(checkout, /custom_fields: \[triggerField\(\)\]/, 'Stripe Checkout asks what made them buy now (#86)');
assert.doesNotMatch(checkout, /notice=trigger|form\.get\('trigger'\)/, 'checkout no longer needs the /kits question');
const sales = readFileSync('src/lib/server/kits/sales.ts', 'utf8');
assert.match(sales, /purchase_trigger, subscription_type\)/);
assert.match(sales, /\$\{subscription \? subscriptionType\(plan\) : null\}\)/, 'subscriptions store monthly or annual');
assert.match(sales, /set subscription_type = \$\{type\}/, 'a monthly/annual switch is kept');
assert.match(readFileSync('src/lib/server/kits/launch.ts', 'utf8'), /coalesce\(e\.subscription_type,/);
assert.match(sales, /const trigger = triggerFromSession\(session\)/);

// Stripe checkout field (#86): a required dropdown with every trigger, alphanumeric values mapped back
{
  const f = triggerField();
  assert.equal(f.key, TRIGGER_FIELD_KEY);
  assert.match(f.key, /^[a-z0-9]+$/, 'Stripe keys are alphanumeric');
  assert.equal(f.type, 'dropdown');
  assert.equal(f.optional, false, 'required');
  assert.ok(f.label.custom.length <= 50, 'Stripe label limit');
  assert.equal(f.dropdown.options.length, PURCHASE_TRIGGERS.length);
  for (const o of f.dropdown.options) assert.match(o.value, /^[a-zA-Z0-9]{1,100}$/, 'Stripe option values are alphanumeric');
  assert.equal(new Set(f.dropdown.options.map((o) => o.value)).size, PURCHASE_TRIGGERS.length, 'values stay unique');
  for (const t of PURCHASE_TRIGGERS) {
    const s = { custom_fields: [{ key: TRIGGER_FIELD_KEY, dropdown: { value: stripeTriggerValue(t.id) } }] };
    assert.equal(triggerFromSession(s), t.id, `${t.id} maps back`);
  }
  assert.equal(triggerFromSession({ custom_fields: [{ key: TRIGGER_FIELD_KEY, dropdown: { value: 'technicaldecision' } }] }), 'technical_decision');
  assert.equal(triggerFromSession({ custom_fields: [{ key: TRIGGER_FIELD_KEY, dropdown: { value: 'made_up' } }] }), null, 'unknown value');
  assert.equal(triggerFromSession({ custom_fields: [], metadata: { trigger: 'incident' } }), 'incident', 'checkouts started before #86 keep metadata');
  assert.equal(triggerFromSession({ metadata: { trigger: '__proto__' } }), null);
  assert.equal(triggerFromSession({}), null, 'before #71');
}
assert.match(readFileSync('netlify/database/migrations/024_kit_purchase_trigger.sql', 'utf8'), /add column if not exists purchase_trigger text/);
assert.match(readFileSync('netlify/database/migrations/024_kit_purchase_trigger.sql', 'utf8'), /subscription_type text check \(subscription_type in \('monthly', 'annual'\)\)/);

console.log('kits-launch: ok');
