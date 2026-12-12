// Product launches (#114), server functions against fakes: licence check-in, reservation cancel,
// beta approval limits and update recipients. Run: npm test
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { registerHooks } from 'node:module';

const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const g = 'globalThis.__ls';
const SQL = `(strings, ...values) => { const q = strings.join('?'); ${g}.queries.push({ q, values }); return Promise.resolve(${g}.rows.shift() ?? []); }`;
const FAKES: Record<string, string> = {
  'server-only': 'export {};',
  '../config': `export const SITE_URL = 'https://emruz.test';`,
  '../db': `export const db = () => { const f = ${SQL}; f.begin = async (fn) => fn(${SQL}); return f; };
    export const logEvent = async (kind, detail) => { ${g}.events.push({ kind, detail }); };
    export const rateLimit = async () => true;`,
  '../alerts': `export const securityEvent = async (kind, detail) => { ${g}.events.push({ kind: 'security:' + kind, detail }); };`,
  '../email': `export const sendEmail = async (to, subject, body) => { ${g}.emails.push({ to, subject, body }); };
    export const sendEmailBatch = async (mails) => { ${g}.batches.push(mails); return mails.length; };`,
  '../lease': `export const signingKey = () => { if (globalThis.__signing?.fail) throw new Error('MOTIV_LICENSE_PRIVATE_KEY is not set'); return { key: ${g}.key, kid: 'k1' }; };`,
  '../accounts': `export const accountForEmail = async () => 'acct-1';`,
  '../settings': `export const siteSettings = async () => ({ stripeAutomaticTax: false });`,
  '../stripe': `export const stripe = () => ({ paymentMethods: { detach: async (id) => { ${g}.detached.push(id); } } });`,
  // The active launches flag (#179): recorded, never written to .data
  './flag': `export const markLaunch = async (product, at) => { (globalThis.__flag ??= []).push({ product, from: at.toISOString() }); };`,
  '../waitlist': `export const waitlistProduct = async (key) => (${g}.products[key] ?? null);
    export const leaveLink = (id) => 'https://emruz.test/waitlist/leave?id=' + id + '&sig=signed';`,
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec in FAKES && (!spec.startsWith('.') || ctx.parentURL?.includes('/src/lib/server/launch/'))) return fake(FAKES[spec]);
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

type St = {
  queries: { q: string; values: unknown[] }[]; rows: unknown[][]; events: { kind: string }[]; emails: { to: string; subject: string; body: string }[];
  batches: unknown[][]; detached: string[]; key: crypto.KeyObject; products: Record<string, unknown>;
};
const SECRET = 'test-link-signing-secret-0123456789abcdef';
process.env.LINK_SIGNING_SECRET = SECRET;
const RID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
const st: St = { queries: [], rows: [], events: [], emails: [], batches: [], detached: [], key: privateKey, products: {} };
(globalThis as unknown as { __ls: St }).__ls = st;
const reset = () => Object.assign(st, { queries: [], rows: [], events: [], emails: [], batches: [], detached: [], products: { 'motiv-brain': { key: 'motiv-brain', name: 'Motiv Brain', active: true, beta_places: 2 } } });
const flat = (s: string) => s.replace(/\s+/g, ' ');
const FAKE_SIGNING = { fail: false };
(globalThis as unknown as { __signing: typeof FAKE_SIGNING }).__signing = FAKE_SIGNING;

const core = await import('../src/lib/server/launch/core.ts');
const lic = await import('../src/lib/server/launch/licences.ts');
const offer = await import('../src/lib/server/launch/offer.ts');
const beta = await import('../src/lib/server/launch/beta.ts');
const upd = await import('../src/lib/server/launch/updates.ts');
const DAY = core.DAY;
const T0 = Date.parse('2027-03-01T17:00:00Z');
const KEY = 'BRAIN-AAAA-BBBB-CCCC-DDDD';
const row = (o: Record<string, unknown> = {}) => ({ id: 'l1', product: 'motiv-brain', licence_key: KEY, email: 'a@b.co', account_id: null, kind: 'beta', source: 'beta', status: 'active', expires_at: null, ...o });

// ---------- Check-in ----------
{
  reset();
  st.rows.push([row()], [], [{ device_id: 'dev-12345678' }]);
  const ok = await lic.checkIn('motiv-brain', KEY, 'dev-12345678', { name: 'Mac', platform: 'macos' }, T0);
  assert.equal(ok.status, 200);
  const payload = core.verifyProductLease(publicKey, String(ok.body.lease));
  assert.ok(payload, 'signed BRAIN1 lease');
  assert.match(flat(st.queries[0].q), /where key_hash = \? and product = \?/, 'looked up by hash');
  assert.equal(st.queries[0].values[0], core.keyHash(KEY));
  assert.equal(payload!.key, KEY);
  assert.equal(payload!.lease_expires, core.iso(T0 + 14 * DAY));
  assert.match(flat(st.queries[1].q), /select id from product_licences where id = \? for update/, 'licence locked for the count');
  assert.match(flat(st.queries[2].q), /\(select count\(\*\) from product_licence_devices where licence_id = \?\) < \?/, 'device limit in the insert');
  assert.equal(st.queries[2].values.at(-1), core.LICENCE_DEVICES);

  reset();
  st.rows.push([row()], [], []);
  assert.equal((await lic.checkIn('motiv-brain', KEY, 'dev-87654321', {}, T0)).body.error, 'seat_limit', 'a 4th computer is refused');

  reset();
  st.rows.push([]);
  assert.equal((await lic.checkIn('motiv-brain', KEY, 'dev-12345678', {}, T0)).status, 404, 'unknown key');

  reset();
  st.rows.push([row({ expires_at: new Date(T0) })]);
  const exp = await lic.checkIn('motiv-brain', KEY, 'dev-12345678', {}, T0 + 1);
  assert.equal(exp.body.error, 'expired', 'beta ended');
  assert.equal(exp.body.buy_url, 'https://emruz.test/motiv/brain');
  assert.equal(st.queries.length, 1, 'no device added for an ended licence');

  reset();
  st.rows.push([row({ status: 'revoked' })]);
  assert.equal((await lic.checkIn('motiv-brain', KEY, 'dev-12345678', {}, T0)).body.error, 'revoked');

  // No signing key: fails before a computer slot is taken
  reset();
  st.rows.push([row()]);
  const saved = st.key;
  (st as { key: unknown }).key = undefined;
  FAKE_SIGNING.fail = true;
  await assert.rejects(() => lic.checkIn('motiv-brain', KEY, 'dev-12345678', {}, T0));
  FAKE_SIGNING.fail = false;
  st.key = saved;
  assert.equal(st.queries.length, 1, 'no device registered without a signing key');

  reset();
  assert.equal((await lic.checkIn('motiv-brain', KEY, 'bad', {}, T0)).body.error, 'invalid_request');
  assert.equal(st.queries.length, 0);

  reset();
  st.rows.push([row({ kind: 'lifetime', source: 'founder' })], [], [{ device_id: 'dev-12345678' }]);
  const life = await lic.checkIn('motiv-brain', KEY, 'dev-12345678', {}, T0);
  assert.equal(core.verifyProductLease(publicKey, String(life.body.lease))!.perpetual, true);
}

// ---------- Reservation cancel ----------
{
  const sig = core.linkSignature(SECRET, 'reservation-cancel', RID);
  reset();
  st.rows.push([{ id: RID, product: 'motiv-brain', email: 'a@b.co', stripe_payment_method_id: 'pm_1' }]);
  assert.deepEqual(await offer.cancelReservation(RID, sig), { ok: true, name: 'Motiv Brain' });
  assert.match(flat(st.queries[0].q), /update reservations set status = 'cancelled', .* where id = \? and status = 'reserved'/, 'only a reservation not yet charged');
  assert.deepEqual(st.detached, ['pm_1'], 'card removed');
  assert.match(st.emails[0].body, /nothing was charged/);

  reset();
  st.rows.push([], [{ 1: 1 }]);
  assert.deepEqual(await offer.cancelReservation(RID, sig), { ok: false, reason: 'not_cancellable' }, 'already charged or cancelled');
  assert.equal(st.detached.length, 0);
  reset();
  assert.deepEqual(await offer.cancelReservation(RID, core.linkSignature(SECRET, 'waitlist-leave', RID)), { ok: false, reason: 'not_found' }, 'wrong link kind');
  assert.deepEqual(await offer.cancelReservation(RID, 'x'.repeat(32)), { ok: false, reason: 'not_found' });
  assert.equal(st.queries.length, 0, 'a bad signature never reaches the database');
}

// ---------- Close and project cancelled guard by phase ----------
{
  const base = { product: 'motiv-brain', is_open: true, founder_cap: 199, founder_cents: 19900, closed_at: null, charge_at: null, cancelled_at: null, beta_window_days: 14 };
  reset();
  st.rows.push([{ ...base, closed_at: new Date(Date.now() - 8 * DAY), charge_at: new Date(Date.now() - DAY) }]);
  assert.match(((await offer.cancelProject('motiv-brain', 'admin:me')) as { error: string }).error, /Charges have already run/, 'no project cancel after charging');
  reset();
  st.rows.push([{ ...base, closed_at: new Date(), charge_at: new Date(Date.now() + DAY) }]);
  assert.match(((await offer.closeOffer('motiv-brain', 's', 'b', 'admin:me')) as { error: string }).error, /already closed/, 'no second close, no postpone');
  reset();
  st.rows.push([{ ...base, cancelled_at: new Date() }], [{ n: 0 }]);
  assert.deepEqual(await offer.cancelProject('motiv-brain', 'admin:me'), { ok: false, error: 'Already cancelled.' });
}

// ---------- Beta approvals stop at the beta places ----------
{
  reset();
  st.rows.push([], [], [{ n: 2 }]);
  assert.match(String(await beta.approveApplicant('motiv-brain', 'w1', 'admin:me')), /All 2 beta places are taken/);
  assert.equal(st.emails.length, 0);

  reset();
  st.rows.push([], [], [{ n: 0 }], []);
  assert.match(String(await beta.approveApplicant('motiv-brain', 'w1', 'admin:me')), /not waiting for a decision, or has not confirmed/);

  reset();
  st.rows.push([], [], [{ n: 1 }], [{ email: 'a@b.co' }], [{ id: 'l2' }]);
  assert.equal(await beta.approveApplicant('motiv-brain', 'w1', 'admin:me'), null);
  assert.equal(st.emails[0].to, 'a@b.co');
  const emailed = /BRAIN-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}/.exec(st.emails[0].body)?.[0];
  assert.ok(emailed, 'licence key emailed');
  const ins = st.queries.find((x) => /insert into product_licences/.test(x.q))!;
  assert.match(flat(ins.q), /\(product, key_hash, key_last4,/, 'stored as a hash and last four');
  assert.equal(ins.values[1], core.keyHash(emailed!));
  assert.equal(ins.values[2], emailed!.slice(-4));
  assert.ok(!ins.values.includes(emailed), 'the plain key is never stored');
  assert.match(st.emails[0].body, /we don't store your key/);

  reset();
  st.products['plain-app'] = { key: 'plain-app', name: 'Plain', active: true, beta_places: null };
  assert.equal(await beta.approveApplicant('plain-app', 'w1', 'admin:me'), 'This product has no beta places.');
}

// ---------- Lost key: a new one replaces it ----------
{
  reset();
  st.rows.push([{ product: 'motiv-brain', email: 'a@b.co', kind: 'lifetime', status: 'active' }], [], []);
  assert.equal(await lic.replaceKey('l1', 'Motiv Brain', 'admin:me'), null);
  assert.match(flat(st.queries[1].q), /update product_licences set key_hash = \?, key_last4 = \?/);
  assert.match(flat(st.queries[2].q), /delete from product_licence_devices where licence_id = \?/, 'old computers freed');
  const key = /BRAIN-[0-9A-Z-]{19}/.exec(st.emails[0].body)?.[0];
  assert.ok(key && st.queries[1].values[0] === core.keyHash(key), 'emailed key matches the stored hash');
  assert.match(st.emails[0].subject, /new Motiv Brain licence key/);
  reset();
  st.rows.push([{ product: 'motiv-brain', email: 'a@b.co', kind: 'lifetime', status: 'revoked' }]);
  assert.equal(await lic.replaceKey('l1', 'Motiv Brain', 'admin:me'), 'This licence is revoked.');
}

// ---------- Update recipients: one copy per address, the right way out ----------
{
  reset();
  st.rows.push(
    [],
    [{ email: 'Ann@b.co' }],
    [{ email: 'ann@b.co' }, { email: 'bo@b.co' }],
    [{ id: RID, email: 'bo@b.co' }, { id: RID.replace('7c9e', '8c9e'), email: 'cy@b.co' }],
  );
  const r = await upd.updateRecipients('motiv-brain', ['founders', 'beta', 'waitlist']);
  assert.deepEqual(r.map((x) => x.email), ['ann@b.co', 'bo@b.co', 'cy@b.co'], 'deduplicated across groups');
  assert.match(r[0].footer, /founder/);
  assert.match(r[1].footer, /beta tester/);
  assert.ok(r[2].footer.includes(`waitlist/leave?id=${RID.replace('7c9e', '8c9e')}&sig=`), 'signed leave link');
  assert.match(flat(st.queries[3].q), /confirmed_at is not null and left_at is null/);

  reset();
  st.rows.push([], [{ id: RID, email: 'cy@b.co' }]);
  const only = await upd.updateRecipients('motiv-brain', ['waitlist']);
  assert.equal(st.queries.length, 2, 'only the chosen group is read, after the opt-outs');
  assert.equal(only.length, 1);
}

console.log('launch server tests passed');
