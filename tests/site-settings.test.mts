// Site settings (#74): the registry, checks per setting, defaults, Motiv Stripe price rules (#87),
// the migration, and that the moved variables are no longer read from the environment.
// Run: node --conditions=react-server --experimental-strip-types tests/site-settings.test.mts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import {
  checkSetting, displayValue, effectiveSetting, isDay, KITS_LAUNCH_DATE, resolveSettings, settingDef, SETTINGS, storedForm,
} from '../src/lib/server/settings-core.ts';
import { motivLookupKey, priceProblem } from '../src/lib/server/motiv-prices.ts';

const MOVED = [
  'KITS_SALES_OPEN', 'KITS_LIFETIME_UNTIL', 'SKILLS_REF', 'MOTIV_SALES_OPEN', 'MOTIV_DEFAULT_SEATS', 'MOTIV_LEASE_DAYS',
  'MOTIV_PAST_DUE_GRACE_DAYS', 'STRIPE_AUTOMATIC_TAX',
  'CONTACT_TO', 'ASSESSMENT_NOTIFY_TO', 'ALERT_EMAILS', 'EMAIL_REPLY_TO',
];
/** Replaced by Stripe lookup keys (#87): not a setting and not read from the environment. */
const RETIRED = ['STRIPE_PRICE_MONTHLY', 'STRIPE_PRICE_ANNUAL', 'STRIPE_PRICE_LIFETIME'];

// ---------- Registry ----------
assert.deepEqual(SETTINGS.filter((s) => s.env).map((s) => s.env).sort(), [...MOVED].sort(), 'every moved variable has a setting');
assert.deepEqual(SETTINGS.filter((s) => !s.env).map((s) => s.key), ['motiv_windows_signed', 'motiv_min_version', 'suite_sales_open', 'motiv_lifetime_places', 'motiv_lifetime_until', 'brain_lifetime_places', 'brain_lifetime_until', 'brain_beta_lifetime_places', 'brain_beta_lifetime_until', 'kits_lifetime_places', 'kits_lifetime_apps', 'suite_lifetime_places', 'suite_lifetime_until', 'sales_to', 'support_to', 'kb_hold', 'email_daily_budget', 'idle_sign_out_minutes', 'chat_digest_to'], 'settings added since #74 have no variable (#96, #97, #98, #116, #138, #140, #149, #164, #166, #177)');
assert.equal(new Set(SETTINGS.map((s) => s.key)).size, SETTINGS.length, 'keys are unique');
for (const s of [...SETTINGS.map((d) => d.key), KITS_LAUNCH_DATE]) assert.match(s, /^[a-z_]{1,40}$/, `${s} fits the migration 027 check`);
for (const s of SETTINGS) {
  if (s.fallback !== null) assert.deepEqual(checkSetting(s, s.fallback), { ok: true, value: s.fallback }, `${s.key} default passes its own check`);
  if (s.kind === 'number') assert.ok(s.min !== undefined && s.max !== undefined, `${s.key} has a range`);
}
assert.equal(settingDef('__proto__'), undefined);
assert.equal(settingDef('nope'), undefined);

// ---------- Defaults ----------
const d = resolveSettings({});
assert.equal(d.kitsSalesOpen, false);
assert.equal(d.motivSalesOpen, false);
assert.equal(d.suiteSalesOpen, false);
assert.deepEqual(d.founder, { motiv: { places: 152, until: '2027-12-21' }, brain: { places: 152, until: '2027-12-21' }, brain_beta: { places: 152, until: '2027-12-21' }, kits: { places: 152, until: '2027-12-21' }, suite: { places: 152, until: '2027-12-21' } }, 'founder lifetimes (#138, #140)');
assert.equal(d.kitsLifetimeApps, 3, 'kits lifetime connected apps (#164)');
assert.equal(d.skillsRef, null);
assert.equal(d.motivDefaultSeats, 2);
assert.equal(d.motivLeaseDays, 30);
assert.equal(d.motivPastDueGraceDays, 7);
assert.ok(!('stripePrices' in d), 'Motiv prices are found by Stripe lookup key, not set here (#87)');
assert.ok(!SETTINGS.some((x) => x.key.startsWith('stripe_price_')), 'no Motiv price settings (#87)');
assert.equal(d.stripeAutomaticTax, true, 'sales tax on unless turned off');
assert.equal(d.contactTo, 'info@emruz.com');
assert.equal(d.assessmentNotifyTo, 'sales@emruz.com');
assert.deepEqual(d.alertEmails, []);
assert.equal(d.emailReplyTo, 'info@emruz.com');
assert.equal(d.salesTo, 'sales@emruz.com');
assert.equal(d.supportTo, 'support@emruz.com');
assert.deepEqual(d.chatDigestTo, []);
assert.equal(d.kbHold, null);
assert.equal(resolveSettings({ kb_hold: 'v2026.11.2' }).kbHold, 'v2026.11.2');
assert.deepEqual(resolveSettings({ chat_digest_to: 'a@emruz.com, b@emruz.com' }).chatDigestTo, ['a@emruz.com', 'b@emruz.com']);
assert.equal(resolveSettings({ sales_to: 'Leads@Emruz.com' }).salesTo, 'leads@emruz.com');
assert.equal(resolveSettings({ support_to: 'not an email' }).supportTo, 'support@emruz.com', 'a bad stored value falls back');
assert.equal(d.kitsLaunchDate, null);

// ---------- Stored values ----------
const s = resolveSettings({
  kits_sales_open: 'true', motiv_sales_open: 'true', motiv_lease_days: '30', stripe_automatic_tax: 'false',
  stripe_price_monthly: 'price_1AbCdEf', // left in the table from before #87; ignored
  alert_emails: 'a@emruz.com, b@emruz.com', skills_ref: 'v2026.11.5',
  kits_launch_date: '2026-12-01',
});
assert.equal(s.kitsSalesOpen, true);
assert.equal(s.motivSalesOpen, true);
assert.equal(s.motivLeaseDays, 30);
assert.equal(s.stripeAutomaticTax, false);
assert.ok(!('stripePrices' in s), 'a stored Motiv price from before #87 is ignored');
assert.deepEqual(s.alertEmails, ['a@emruz.com', 'b@emruz.com']);
assert.equal(s.skillsRef, 'v2026.11.5');
assert.equal(s.kitsLaunchDate, '2026-12-01');
// A stored value that no longer passes falls back to the default rather than breaking the site
const bad = resolveSettings({ motiv_lease_days: '0', motiv_default_seats: 'lots', kits_lifetime_until: '2027-02-30', contact_to: 'nope', skills_ref: 'main', kits_launch_date: 'soon' });
assert.equal(bad.motivLeaseDays, 30);
assert.equal(bad.motivDefaultSeats, 2);
assert.equal(bad.founder.kits.until, '2027-12-21');
assert.equal(bad.contactTo, 'info@emruz.com');
assert.equal(bad.skillsRef, null);
assert.equal(bad.kitsLaunchDate, null);

// ---------- Checks ----------
const def = (k: string) => settingDef(k)!;
const ok = (k: string, v: unknown) => checkSetting(def(k), v);
assert.deepEqual(ok('kits_sales_open', ''), { ok: true, value: null }, 'empty resets to default');
assert.deepEqual(ok('kits_sales_open', '  '), { ok: true, value: null });
assert.deepEqual(ok('kits_sales_open', null), { ok: true, value: null });
assert.deepEqual(ok('kits_sales_open', 'true'), { ok: true, value: 'true' });
assert.equal(ok('kits_sales_open', 'yes').ok, false);
assert.equal(ok('kits_sales_open', 'TRUE').ok, false);
assert.deepEqual(ok('kits_lifetime_until', '2026-11-30'), { ok: true, value: '2026-11-30' });
assert.equal(ok('kits_lifetime_until', '2026-02-29').ok, false, 'not a real day');
assert.equal(ok('kits_lifetime_until', '30/11/2026').ok, false);
assert.ok(isDay('2028-02-29'));
assert.deepEqual(ok('motiv_default_seats', '50'), { ok: true, value: '50' });
assert.deepEqual(ok('motiv_default_seats', '007'), { ok: true, value: '7' }, 'stored as a plain number');
assert.equal(ok('motiv_default_seats', '51').ok, false);
assert.equal(ok('motiv_default_seats', '0').ok, false);
assert.equal(ok('motiv_lease_days', '1.5').ok, false);
assert.equal(ok('motiv_lease_days', '-3').ok, false);
assert.equal(ok('motiv_lease_days', '1e2').ok, false);
assert.deepEqual(ok('motiv_past_due_grace_days', '0'), { ok: true, value: '0' }, 'zero grace allowed');
assert.deepEqual(ok('contact_to', ' Info@Emruz.com '), { ok: true, value: 'info@emruz.com' });
assert.equal(ok('contact_to', 'a@emruz.com, b@emruz.com').ok, false, 'one address only');
assert.equal(ok('contact_to', 'Name <a@emruz.com>').ok, false);
assert.equal(ok('email_reply_to', 'a@emruz').ok, false);
assert.deepEqual(ok('alert_emails', 'A@emruz.com,b@emruz.com , a@emruz.com,'), { ok: true, value: 'a@emruz.com, b@emruz.com' }, 'trimmed, deduplicated');
assert.deepEqual(ok('alert_emails', ' , '), { ok: true, value: null });
const wrong = ok('alert_emails', 'a@emruz.com, not-an-email');
assert.ok(!wrong.ok && wrong.error.includes('not-an-email'));
assert.equal(ok('alert_emails', Array.from({ length: 20 }, (_, i) => `${'x'.repeat(50)}${i}@emruz.com`).join(',')).ok, false, 'fits the column');
assert.equal(ok('alert_emails', Array.from({ length: 21 }, (_, i) => `a${i}@emruz.com`).join(',')).ok, false);
assert.deepEqual(ok('skills_ref', 'v2026.11.5'), { ok: true, value: 'v2026.11.5' });
for (const v of ['main', '2026.11.5', 'v2026.11', '../v2026.11.5']) assert.equal(ok('skills_ref', v).ok, false, v);
const err = ok('motiv_lease_days', '999');
assert.ok(!err.ok && err.error.startsWith('Lease length (days):'), 'errors name the setting');

// ---------- Stripe prices (found by lookup key, #87) ----------
assert.equal(motivLookupKey('monthly'), 'motiv_monthly');
assert.equal(motivLookupKey('annual'), 'motiv_annual');
assert.equal(motivLookupKey('lifetime'), 'motiv_lifetime');
{
  const stripeSrc = readFileSync('src/lib/server/stripe.ts', 'utf8');
  assert.match(stripeSrc, /prices\.list\(\{ lookup_keys: \[motivLookupKey\(plan\)\], active: true/, 'prices come from Stripe by lookup key');
  assert.match(stripeSrc, /return p && !priceProblem\(plan, p\) \? p\.id : null/, 'a price that does not fit its plan turns that checkout off');
  assert.match(readFileSync('src/lib/server/health.ts', 'utf8'), /motivPriceProblem\(p\)/, '/admin/motiv health reports a missing or wrong lookup key');
  assert.match(readFileSync('src/app/api/motiv/checkout/route.ts', 'utf8'), /await priceId\(plan\)/);
}
const base = { currency: 'usd', lookup_key: null };
const rec = (interval: string, n = 1) => ({ ...base, active: true, type: 'recurring', recurring: { interval, interval_count: n } });
const once = { ...base, active: true, type: 'one_time', recurring: null };
assert.equal(priceProblem('monthly', rec('month')), null);
assert.equal(priceProblem('annual', rec('year')), null);
assert.equal(priceProblem('lifetime', once), null);
assert.ok(priceProblem('monthly', rec('year')));
assert.ok(priceProblem('monthly', rec('month', 3)), 'every month, not every 3 months');
assert.ok(priceProblem('annual', once));
assert.ok(priceProblem('lifetime', rec('year')));
assert.ok(priceProblem('lifetime', { ...once, active: false }), 'archived price');
// Product and currency (review sens-5)
assert.match(priceProblem('monthly', { ...rec('month'), currency: 'eur' })!, /USD/, 'US dollars only');
assert.match(priceProblem('lifetime', { ...once, lookup_key: 'kits_release_once' })!, /kits price/, 'not a kits price');
// Each plan may be its own Stripe product (#83)
assert.equal(priceProblem('monthly', { ...rec('month'), product: 'prod_monthly' }), null);
assert.equal(priceProblem('annual', { ...rec('year'), product: 'prod_annual' }), null);
assert.equal(priceProblem('lifetime', { ...once, product: 'prod_lifetime' }), null);

// ---------- Display ----------
assert.equal(displayValue(def('stripe_automatic_tax'), 'true'), 'On');
assert.equal(displayValue(def('stripe_automatic_tax'), 'false'), 'Off');
assert.equal(displayValue(def('alert_emails'), null), 'Not set (admins)');
assert.equal(displayValue(def('motiv_lease_days'), '14'), '14');

// ---------- Migration ----------
const migration = readFileSync('netlify/database/migrations/027_site_settings.sql', 'utf8');
assert.match(migration, /create table if not exists site_settings/);
assert.match(migration, /char_length\(value\) <= 1000/);
assert.match(migration, /'kits_launch_date'/, 'copies the kits launch date');
assert.doesNotMatch(migration, /drop|alter table kit_settings|rename/i, 'kit_settings stays for a rollback');

// ---------- Not read from the environment any more ----------
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|mts|mjs)$/.test(f) ? [p] : [];
  });
}
const readers: string[] = [];
for (const f of files('src')) {
  const text = readFileSync(f, 'utf8');
  for (const v of [...MOVED, ...RETIRED]) if (new RegExp(`process\\.env\\.${v}\\b|process\\.env\\[['"]${v}['"]\\]`).test(text)) readers.push(`${f}: ${v}`);
}
assert.deepEqual(readers, [], 'moved variables are read from site settings only');
const example = readFileSync('.env.example', 'utf8');
for (const v of [...MOVED, ...RETIRED]) assert.doesNotMatch(example, new RegExp(`^#?\\s*${v}=`, 'm'), `${v} is gone from .env.example`);

console.log('site settings tests passed');

// Until saved, the Netlify variable a setting replaced carries over (review logic-A1); a saved value wins; a bad variable is ignored.
{
  const env = { SKILLS_REF: 'v2026.11.2', KITS_LIFETIME_UNTIL: '2026-12-01', STRIPE_AUTOMATIC_TAX: 'false', MOTIV_LEASE_DAYS: '999', KITS_SALES_OPEN: 'true' };
  const r = resolveSettings({}, env);
  assert.equal(r.skillsRef, 'v2026.11.2');
  assert.equal(r.founder.kits.until, '2026-12-01');
  assert.equal(r.stripeAutomaticTax, false);
  assert.equal(r.kitsSalesOpen, true);
  assert.equal(r.motivLeaseDays, 30, 'out-of-range variable falls back to the default');
  assert.equal(resolveSettings({ kits_sales_open: 'false' }, env).kitsSalesOpen, false, 'saved value wins');
  assert.equal(resolveSettings({}, {}).skillsRef, null);
}
console.log('site settings env fallback passed');

// Value in effect and its source; clearing while a Netlify variable is set (review logicA-1)
{
  const tax = def('stripe_automatic_tax');
  const env = { STRIPE_AUTOMATIC_TAX: 'false' };
  assert.deepEqual(effectiveSetting(tax, {}, {}), { value: 'true', source: 'default' });
  assert.deepEqual(effectiveSetting(tax, {}, env), { value: 'false', source: 'netlify' });
  assert.deepEqual(effectiveSetting(tax, { stripe_automatic_tax: 'true' }, env), { value: 'true', source: 'saved' });
  assert.deepEqual(effectiveSetting(tax, { stripe_automatic_tax: '' }, env), { value: 'true', source: 'cleared' }, 'an empty row is the default, not the variable');
  assert.deepEqual(effectiveSetting(tax, { stripe_automatic_tax: 'maybe' }, env), { value: 'true', source: 'default' });
  assert.equal(effectiveSetting(def('skills_ref'), {}, { SKILLS_REF: 'main' }).source, 'default', 'a bad variable is not shown as in effect');
  // Default or blank is stored as an empty row while the variable is set, and removed otherwise
  assert.equal(storedForm(tax, null, env), '');
  assert.equal(storedForm(tax, null, { STRIPE_AUTOMATIC_TAX: '  ' }), null);
  assert.equal(storedForm(tax, null, {}), null);
  assert.equal(storedForm(tax, 'false', env), 'false');
  const cleared = resolveSettings({ stripe_automatic_tax: '', skills_ref: '', kits_sales_open: '' }, { STRIPE_AUTOMATIC_TAX: 'false', SKILLS_REF: 'v2026.11.2', KITS_SALES_OPEN: 'true' });
  assert.equal(cleared.stripeAutomaticTax, true);
  assert.equal(cleared.skillsRef, null, 'a cleared hold stays cleared');
  assert.equal(cleared.kitsSalesOpen, false);
  assert.equal(resolveSettings({ ['__proto__' as string]: 'x' }, {}).kitsSalesOpen, false);
}

// The page shows the value in effect and saves Default as an explicit clear
{
  const page = readFileSync('src/app/admin/settings/page.tsx', 'utf8');
  const actions = readFileSync('src/app/admin/settings/actions.ts', 'utf8');
  assert.match(page, /effectiveSetting\(/, 'Now shows the value in effect');
  assert.doesNotMatch(page, /no longer read/, 'the notice no longer says the variables are ignored');
  assert.match(page, /v === '' \? 'default \(cleared\)'/, 'the change log names an explicit clear');
  assert.match(actions, /storedForm\(def, c\.value\)/, 'Default is stored as a clear while the variable is set');
  assert.doesNotMatch(actions, /same Stripe product|products\.size/, 'Motiv prices may be separate products (#83)');
}

// Settings cache: read failures and saves (review sens-2, logicA-3). The database is faked.
{
  type Rows = { key: string; value: string; updated_by: string; updated_at: Date }[];
  const fake = { reads: 0, next: null as null | (() => Promise<Rows>) };
  (globalThis as Record<string, unknown>).__settingsDb = fake;
  const dbSource = `export const db = () => {
    const f = globalThis.__settingsDb;
    const tag = () => { f.reads++; return f.next(); };
    tag.begin = async (cb) => { const tx = async () => []; tx.json = (v) => v; return cb(tx); };
    return tag;
  };`;
  registerHooks({
    resolve(spec, ctx, next) {
      if (spec === './db' && ctx.parentURL?.endsWith('/settings.ts')) return { url: 'fake:db', shortCircuit: true };
      try {
        return next(spec, ctx);
      } catch (e) {
        if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) return next(`${spec}.ts`, ctx);
        throw e;
      }
    },
    load(url, ctx, next) {
      if (url === 'fake:db') return { format: 'module', source: dbSource, shortCircuit: true };
      return next(url, ctx);
    },
  });
  const st = await import('../src/lib/server/settings.ts');
  const row = (key: string, value: string) => ({ key, value, updated_by: 'admin:a@emruz.com', updated_at: new Date() });

  // First read fails: Netlify variables and defaults are used, marked unread, and not retried on every request
  fake.next = () => Promise.reject(new Error('db down'));
  const err = console.error;
  console.error = () => {};
  assert.equal((await st.siteSettings()).kitsSalesOpen, false);
  console.error = err;
  assert.equal(st.settingsUnread(), true, 'values are a fallback until the settings are read');
  assert.equal(fake.reads, 1);
  await st.siteSettings();
  assert.equal(fake.reads, 1, 'the failure is cached briefly');

  // A save clears the cache; a read that started before the save is not cached
  let release!: (r: Rows) => void;
  fake.next = () => new Promise<Rows>((r) => (release = r));
  await st.saveSetting('kits_sales_open', 'true', 'admin:a@emruz.com');
  const stale = st.siteSettings();
  await st.saveSetting('kits_sales_open', 'false', 'admin:a@emruz.com');
  release([row('kits_sales_open', 'true')]);
  await stale;
  fake.next = () => Promise.resolve([row('kits_sales_open', 'false')]);
  const before = fake.reads;
  assert.equal((await st.siteSettings()).kitsSalesOpen, false, 'the read from before the save was not cached');
  assert.equal(fake.reads, before + 1);
  assert.equal(st.settingsUnread(), false);
  await st.siteSettings();
  assert.equal(fake.reads, before + 1, 'a good read is cached');
}
console.log('site settings cache passed');

// Admin menu links to Site settings, for admins only (#88)
{
  const menu = readFileSync('src/components/AccountMenu.tsx', 'utf8');
  const admin = menu.slice(menu.indexOf('export function adminLinks'), menu.indexOf('export function SessionButtons'));
  assert.match(admin, /if \(!me\?\.account \|\| !me\.isAdmin\) return \[\];/, 'non-admins get no admin links');
  assert.match(admin, /label: 'Privacy'[^\n]*\n\s*\{ label: 'Site settings', href: '\/admin\/settings'/, 'Site settings follows Privacy');
}

// Save bar (#89): forms with several fields put one blue Save button at the top, sticky under the header
{
  const bar = readFileSync('src/components/SaveBar.tsx', 'utf8');
  assert.match(bar, /sticky \$\{inPanel \? 'top-0' : 'top-16'\}/, 'stays in view under the header (top of the panel in the chat, #96)');
  assert.match(bar, /bg-primary(?![\w-])/, 'brand blue (primary)');
  const page = readFileSync('src/app/admin/settings/page.tsx', 'utf8');
  const form = page.slice(page.indexOf('<form action={saveSettings}'), page.indexOf('</form>'));
  assert.ok(form.indexOf('<SaveBar />') >= 0 && form.indexOf('<SaveBar />') < form.indexOf('{GROUPS.map'), 'Save is at the top of the settings form');
  assert.doesNotMatch(form, />Save changes</, 'no second Save button');
  assert.match(readFileSync('AGENTS.md', 'utf8'), /SaveBar/, 'the convention is written down');
}
