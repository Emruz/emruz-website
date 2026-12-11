// Product launches (#114): waiting lists for any product, the founder's offer, the command-line
// beta and its licences, updates, and their wiring. Run: npm test
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';

// Fakes for the server modules the waiting list uses, so it runs without a database or email
const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const g = 'globalThis.__ln';
const FAKES: Record<string, string> = {
  'server-only': 'export {};',
  './config': `export const SITE_URL = 'https://emruz.test';`,
  '../config': `export const SITE_URL = 'https://emruz.test';`,
  './db': `export const db = () => (strings, ...values) => { ${g}.queries.push({ q: strings.join('?'), values }); return Promise.resolve(${g}.rows.shift() ?? []); };
    export const logEvent = async (kind, detail) => { ${g}.events.push({ kind, detail }); };`,
  '@/lib/server/db': `export const rateLimit = async () => ${g}.allow;`,
  // The bot check itself is tested in bot-check.test.mts (#149); here the website field still fails it
  '@/lib/server/bot-check': `export const passesBotCheck = async (f) => !String(f.get('website') ?? '');`,
  './email': `export const sendEmail = async (to, subject, body) => { ${g}.emails.push({ to, subject, body }); };
    export const sendEmailBatch = async (mails) => { ${g}.batches.push(mails); return mails.length; };`,
  'next/headers': `export const headers = async () => new Map([['x-nf-client-connection-ip', '203.0.113.9']]);`,
  'next/navigation': `export const redirect = (u) => { throw Object.assign(new Error('NEXT_REDIRECT'), { url: u }); };`,
};
const ALIAS: Record<string, string> = {
  '@/lib/server/newsletter': '../src/lib/server/newsletter.ts',
  '@/lib/server/waitlist': '../src/lib/server/waitlist.ts',
  '@/lib/launch-shared': '../src/lib/launch-shared.ts',
  '@/lib/server/launch/core': '../src/lib/server/launch/core.ts',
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
const SECRET = 'test-link-signing-secret-0123456789abcdef';
process.env.LINK_SIGNING_SECRET = SECRET;
const UUID = '0b0f9a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
const flat = (s: string) => s.replace(/\s+/g, ' ');
const core = await import('../src/lib/server/launch/core.ts');
const shared = await import('../src/lib/launch-shared.ts');
const DAY = core.DAY;
const T0 = Date.parse('2027-03-01T17:00:00Z');

// ---------- Founder's offer: phases, cap, charge day, payment hold ----------
{
  const base = { is_open: false, founder_cap: 199, closed_at: null, charge_at: null, cancelled_at: null };
  assert.equal(core.offerPhase(base, T0), 'off', 'hidden until switched on');
  const open = { ...base, is_open: true };
  assert.equal(core.offerPhase(open, T0), 'open');
  const charge = core.chargeAtFor(T0);
  assert.equal(charge.getTime() - T0, core.NOTICE_DAYS * DAY, 'charged 7 days after closing');
  assert.equal(core.NOTICE_DAYS, 7);
  const closed = { ...base, closed_at: new Date(T0), charge_at: charge };
  assert.equal(core.offerPhase(closed, T0 + DAY), 'closing', 'notice window');
  assert.equal(core.offerPhase(closed, charge.getTime() - 1), 'closing');
  assert.equal(core.offerPhase(closed, charge.getTime()), 'launched', 'charge day');
  assert.equal(core.offerPhase({ ...closed, cancelled_at: new Date(T0) }, T0 + 30 * DAY), 'cancelled', 'cancelled wins');

  // Places and the last day are site settings (#138)
  const terms = { places: 152, until: '2027-12-21' };
  assert.deepEqual(core.canReserve(open, 0, false, terms, T0), { ok: true });
  assert.deepEqual(core.canReserve(open, 151, false, terms, T0), { ok: true }, 'the 152nd place');
  assert.deepEqual(core.canReserve(open, 152, false, terms, T0), { ok: false, reason: 'full' }, 'the 153rd is refused');
  assert.deepEqual(core.canReserve(open, 0, false, terms, Date.parse('2027-12-21T23:59:59Z')), { ok: true }, 'open through the last day');
  assert.deepEqual(core.canReserve(open, 0, false, terms, Date.parse('2027-12-22T00:00:00Z')), { ok: false, reason: 'closed' }, 'closed after the last day');
  assert.deepEqual(core.canReserve(open, 0, false, { places: 152, until: 'soon' }, T0), { ok: false, reason: 'closed' }, 'no valid day, no sale');
  assert.deepEqual(core.canReserve(open, 10, true, terms, T0), { ok: false, reason: 'already' });
  assert.deepEqual(core.canReserve(base, 0, false, terms, T0), { ok: false, reason: 'not_open' });
  assert.deepEqual(core.canReserve(closed, 0, false, terms, T0 + DAY), { ok: false, reason: 'not_open' }, 'no reservations after close');
  assert.equal(core.placesLeft(199, 200), 0);
  assert.deepEqual([...core.HOLDS_PLACE], ['reserved', 'charging', 'payment_due', 'paid']);

  assert.equal(core.PAYMENT_HOLD_DAYS, 14);
  assert.equal(core.holdExpired(new Date(T0), T0 + 14 * DAY - 1), false);
  assert.equal(core.holdExpired(new Date(T0), T0 + 14 * DAY), true, 'place released after 14 days');
  assert.equal(core.isCancellable('reserved'), true);
  for (const s of ['charging', 'payment_due', 'paid', 'cancelled', 'released', 'project_cancelled'] as const) assert.equal(core.isCancellable(s), false, s);
}

// ---------- Beta: window, reminder, licence end, leases ----------
{
  const charge = new Date(T0);
  const end = core.betaWindowEnd(charge, 14);
  assert.equal(end.getTime(), T0 + 14 * DAY);
  assert.equal(core.betaReminderDue(charge, 14, null, T0 + 10 * DAY), false, 'not yet');
  assert.equal(core.betaReminderDue(charge, 14, null, T0 + 11 * DAY), true, '3 days before the end');
  assert.equal(core.betaReminderDue(charge, 14, new Date(), T0 + 12 * DAY), false, 'sent once');
  assert.equal(core.betaReminderDue(charge, 14, null, T0 + 14 * DAY), false, 'not after the end');
  assert.equal(core.betaReminderDue(null, 14, null, T0), false, 'not before launch');

  const beta = { kind: 'beta' as const, status: 'active' as const, expires_at: end };
  assert.equal(core.licenceProblem(beta, T0), null);
  assert.equal(core.licenceProblem(beta, end.getTime()), 'expired', 'beta stops when the window ends');
  assert.equal(core.licenceProblem({ ...beta, expires_at: null }, T0 + 1000 * DAY), null, 'no end before launch');
  assert.equal(core.licenceProblem({ ...beta, status: 'revoked' }, T0), 'revoked');
  const life = { kind: 'lifetime' as const, status: 'active' as const, expires_at: null };
  assert.equal(core.licenceProblem(life, T0 + 9999 * DAY), null);

  assert.equal(core.leaseEnd(life, T0), core.PERPETUAL);
  assert.equal(core.leaseEnd({ ...beta, expires_at: null }, T0), core.iso(T0 + core.BETA_LEASE_DAYS * DAY), '14-day beta lease');
  assert.equal(core.leaseEnd(beta, end.getTime() - DAY), core.iso(end), 'never past the beta end');

  const launched = { is_open: false, founder_cap: 199, closed_at: new Date(T0 - 7 * DAY), charge_at: charge, cancelled_at: null, beta_cents: 9900, beta_window_days: 14 };
  assert.equal(core.betaOfferOpen(launched, T0 - 1), false, 'not before release');
  assert.equal(core.betaOfferOpen(launched, T0), true, 'open on release day');
  assert.equal(core.betaOfferOpen(launched, T0 + 14 * DAY), false, 'closed after 14 days');
  assert.equal(core.betaOfferOpen({ ...launched, beta_cents: null }, T0), false);
}

// ---------- Licence keys and BRAIN1 leases ----------
{
  const key = core.newLicenceKey('motiv-brain');
  assert.match(key, /^BRAIN-[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/);
  assert.equal(core.normalizeLicenceKey('motiv-brain', key.toLowerCase().replace(/-/g, '')), key);
  assert.equal(core.normalizeLicenceKey('motiv-brain', key.replace('BRAIN', 'MOTIV')), null, 'a Motiv key is not a Brain key');
  assert.equal(core.normalizeLicenceKey('motiv-brain', 'BRAIN-1234'), null);
  assert.throws(() => core.newLicenceKey('other'));
  assert.equal(core.validDeviceId('dev-12345678'), true);
  assert.equal(core.validDeviceId('short'), false);

  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const payload = {
    v: 1 as const, product: 'motiv-brain', lease_id: 'l1', key, device: 'dev-12345678', kind: 'beta' as const,
    issued_at: core.iso(T0), lease_expires: core.iso(T0 + DAY), server_time: core.iso(T0), perpetual: false,
  };
  const token = core.signProductLease(privateKey, 'k1', payload);
  assert.match(token, /^BRAIN1\.k1\./);
  assert.deepEqual(core.verifyProductLease(publicKey, token), payload);
  // Relabelled as a Motiv lease, the signature does not verify the way Motiv checks it (payload alone)
  const [, , body, sig] = token.split('.');
  assert.equal(crypto.verify(null, Buffer.from(body, 'base64url'), publicKey, Buffer.from(sig, 'base64url')), false, 'not a valid MOTIV2 lease');
  // Tampered payload fails
  const forged = Buffer.from(JSON.stringify({ ...payload, kind: 'lifetime' })).toString('base64url');
  assert.equal(core.verifyProductLease(publicKey, `BRAIN1.k1.${forged}.${sig}`), null);
}

// ---------- Small helpers ----------
{
  assert.equal(core.cleanSource('/motiv/brain?utm=x#join'), '/motiv/brain');
  assert.equal(core.cleanSource('https://evil.example/'), null);
  assert.equal(core.cleanSource('/<script>'), null);
  assert.equal(core.csvField('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`, 'formulas neutralised');
  assert.equal(core.csvRow(['a@b.co', null, 3]), '"a@b.co","","3"');
  assert.equal(core.dollars(19900), '$199');
  assert.equal(core.dollars(950), '$9.50');
  assert.match(shared.consentText('Motiv Brain'), /launch news and occasional updates about Motiv Brain/);
  assert.match(shared.consentText('Motiv Brain'), /leave the list at any time/);
  assert.equal(shared.isAiTools('both'), true);
  assert.equal(shared.isAiTools('__proto__'), false);
  assert.equal(core.isProductKey('motiv-brain'), true);
  assert.equal(core.isProductKey('Motiv Brain'), false);
  assert.ok(core.isAudience('founders') && core.isAudience('beta') && core.isAudience('waitlist'));

  // Signed links: valid only for the same purpose, id and secret
  const sig = core.linkSignature(SECRET, 'reservation-cancel', UUID);
  assert.equal(sig.length, 32);
  assert.equal(core.linkValid(SECRET, 'reservation-cancel', UUID, sig), true);
  assert.equal(core.linkValid(SECRET, 'waitlist-leave', UUID, sig), false, 'another purpose');
  assert.equal(core.linkValid('another-secret-0123456789abcdefghij', 'reservation-cancel', UUID, sig), false, 'another secret');
  assert.equal(core.linkValid(SECRET, 'reservation-cancel', UUID.replace('0b', '0c'), sig), false, 'another id');
  assert.equal(core.linkValid(SECRET, 'reservation-cancel', UUID, sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A')), false, 'tampered');
  assert.equal(core.linkValid(SECRET, 'reservation-cancel', 'not-a-uuid', sig), false);
  assert.equal(core.linkValid(SECRET, 'reservation-cancel', UUID, undefined), false);
  // Licence keys stored as a hash and last four
  assert.equal(core.keyHash('BRAIN-AAAA-BBBB-CCCC-DDDD'), crypto.createHash('sha256').update('BRAIN-AAAA-BBBB-CCCC-DDDD').digest('hex'));
  assert.equal(core.keyLast4('BRAIN-AAAA-BBBB-CCCC-DDDD'), 'DDDD');
  assert.equal(core.isAudience('everyone'), false);
}

// ---------- Waiting list for any product (runs against fakes) ----------
{
  type St = { queries: { q: string; values: unknown[] }[]; rows: unknown[][]; events: unknown[]; allow: boolean; emails: { to: string; subject: string; body: string }[]; batches: { to: string; text: string }[][] };
  const st: St = { queries: [], rows: [], events: [], allow: true, emails: [], batches: [] };
  (globalThis as unknown as { __ln: St }).__ln = st;
  const reset = () => Object.assign(st, { queries: [], rows: [], events: [], allow: true, emails: [], batches: [] });
  const w = await import('../src/lib/server/waitlist.ts');
  const { joinWaitlistAction } = await import('../src/app/waitlist/actions.ts');
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  const idle = { status: 'idle' as const };
  const brain = { key: 'motiv-brain', name: 'Motiv Brain', active: true, beta_places: 50 };

  // Sign-up with consent, source page, AI tools and a beta application: one confirmation email
  reset();
  st.rows.push([brain], [{ id: UUID, confirmed_at: null, left_at: null }]);
  assert.deepEqual(
    await joinWaitlistAction(idle, fd({ product: 'motiv-brain', email: ' Ann@Example.com ', consent: 'yes', source: '/motiv/brain', ai_tools: 'coding', beta: 'yes', beta_use: 'My SaaS' })),
    { status: 'check' },
  );
  const ins = st.queries[1];
  assert.match(flat(ins.q), /insert into waitlist \(product, email, consent_text, source, ai_tools, beta_use, beta_status\)/, 'no token stored');
  assert.equal(ins.values[0], 'motiv-brain');
  assert.equal(ins.values[1], 'ann@example.com');
  assert.match(String(ins.values[2]), /launch news and occasional updates about Motiv Brain/, 'consent recorded');
  assert.equal(ins.values[3], '/motiv/brain', 'source page recorded');
  assert.equal(ins.values[4], 'coding');
  assert.equal(ins.values[5], 'My SaaS');
  assert.equal(ins.values[6], 'applied', 'beta application recorded');
  assert.equal(st.emails.length, 1);
  const confirmUrl = /https:\/\/emruz\.test\/waitlist\/confirm\?id=([0-9a-f-]{36})&t=(\d+)&sig=([\w-]{32})/.exec(st.emails[0].body);
  assert.ok(confirmUrl, 'signed confirm link with its request time (#125)');
  assert.equal(confirmUrl![3], core.linkSignature(SECRET, 'waitlist-confirm', UUID, confirmUrl![2]), 'the time is signed too');
  assert.ok(Math.abs(Number(confirmUrl![2]) - Date.now()) < 60_000);
  assert.ok(st.emails[0].body.includes(`https://emruz.test/waitlist/leave?id=${UUID}&sig=${core.linkSignature(SECRET, 'waitlist-leave', UUID)}`), 'signed leave link');
  assert.match(st.emails[0].body, /You agree to: Email me launch news/);

  // No consent, bad email, bad product key, unknown or paused product: refused
  for (const bad of [
    { product: 'motiv-brain', email: 'a@b.co' },
    { product: 'motiv-brain', email: 'nope', consent: 'yes' },
    { product: 'Bad Key', email: 'a@b.co', consent: 'yes' },
  ]) {
    reset();
    assert.deepEqual(await joinWaitlistAction(idle, fd(bad)), { status: 'invalid' }, JSON.stringify(bad));
    assert.equal(st.queries.length, 0, 'never reaches the database');
  }
  reset();
  st.rows.push([]);
  assert.deepEqual(await joinWaitlistAction(idle, fd({ product: 'unknown', email: 'a@b.co', consent: 'yes' })), { status: 'invalid' });
  reset();
  st.rows.push([{ ...brain, active: false }]);
  assert.deepEqual(await joinWaitlistAction(idle, fd({ product: 'motiv-brain', email: 'a@b.co', consent: 'yes' })), { status: 'invalid' }, 'paused');
  // No beta places: a beta tick is not recorded as an application
  reset();
  st.rows.push([{ key: 'other-app', name: 'Other app', active: true, beta_places: null }], [{ id: UUID, confirmed_at: null, left_at: null }]);
  await joinWaitlistAction(idle, fd({ product: 'other-app', email: 'a@b.co', consent: 'yes', beta: 'yes' }));
  assert.equal(st.queries[1].values[6], null);
  // A second product key works with no code change: its name comes from the database
  assert.equal(st.queries[1].values[0], 'other-app');
  assert.match(st.emails[0].subject, /Other app/);
  // Spam trap (bot check, #149) and rate limit
  reset();
  assert.deepEqual(await joinWaitlistAction(idle, fd({ product: 'motiv-brain', email: 'a@b.co', consent: 'yes', website: 'x' })), { status: 'check' });
  assert.equal(st.queries.length + st.emails.length, 0);
  reset();
  st.allow = false;
  st.rows.push([brain]);
  assert.deepEqual(await joinWaitlistAction(idle, fd({ product: 'motiv-brain', email: 'a@b.co', consent: 'yes' })), { status: 'limited' });

  // Already confirmed: no second email
  reset();
  st.rows.push([{ id: UUID, confirmed_at: new Date(), left_at: null }]);
  await w.joinWaitlist(brain, 'ann@example.com', { source: null, aiTools: null, beta: false, betaUse: null });
  assert.equal(st.emails.length, 0);

  // Confirm and leave: signed links only; a bad or swapped signature never reaches the database
  reset();
  const t = String(Date.now() - 1000);
  st.rows.push([{ product: 'motiv-brain' }], [brain]);
  assert.deepEqual(await w.confirmWaitlist(UUID, core.linkSignature(SECRET, 'waitlist-confirm', UUID, t), t), { ok: true, name: 'Motiv Brain' });
  assert.match(flat(st.queries[0].q), /where id = \? and \(left_at is null or left_at < to_timestamp\(\? \/ 1000\.0\)\)/, 'a link from before leaving does not re-add (#125)');
  reset();
  assert.deepEqual(await w.confirmWaitlist(UUID, core.linkSignature(SECRET, 'waitlist-leave', UUID), undefined), { ok: false, reason: 'invalid' }, 'a leave link does not confirm');
  assert.deepEqual(await w.confirmWaitlist(UUID, core.linkSignature(SECRET, 'waitlist-confirm', UUID), undefined), { ok: false, reason: 'invalid' }, 'an old link without a time no longer works');
  assert.deepEqual(await w.confirmWaitlist(UUID, core.linkSignature(SECRET, 'waitlist-confirm', UUID, t), String(Number(t) + 1)), { ok: false, reason: 'invalid' }, 'the time is signed');
  assert.equal(await w.leaveWaitlist(UUID, 'x'.repeat(32)), null);
  assert.equal(st.queries.length, 0);
  // Expired after CONFIRM_LINK_DAYS (#125)
  const old = String(Date.now() - (core.CONFIRM_LINK_DAYS * DAY + 1000));
  assert.deepEqual(await w.confirmWaitlist(UUID, core.linkSignature(SECRET, 'waitlist-confirm', UUID, old), old), { ok: false, reason: 'expired' });
  assert.equal(st.queries.length, 0, 'an expired link never reaches the database');
  // Left after the link was sent: not re-added
  reset();
  st.rows.push([], [{ 1: 1 }]);
  assert.deepEqual(await w.confirmWaitlist(UUID, core.linkSignature(SECRET, 'waitlist-confirm', UUID, t), t), { ok: false, reason: 'left' });
  // Leave page reads without changing anything; leaving is a POST (#125, edge-8)
  reset();
  st.rows.push([{ product: 'motiv-brain', left_at: null }], [brain]);
  assert.deepEqual(await w.waitlistForLeaveLink(UUID, core.linkSignature(SECRET, 'waitlist-leave', UUID)), { name: 'Motiv Brain', left: false });
  assert.match(flat(st.queries[0].q), /^select product, left_at from waitlist/);
  const leavePage = read('src/app/waitlist/leave/page.tsx');
  assert.match(leavePage, /<form action=\{leaveWaitlistAction\}>/);
  assert.doesNotMatch(leavePage, /leaveWaitlist\(/, 'opening the link does not leave');
  reset();
  st.rows.push([{ product: 'motiv-brain' }], [brain]);
  const { leaveWaitlistAction } = await import('../src/app/waitlist/actions.ts');
  const sigL = core.linkSignature(SECRET, 'waitlist-leave', UUID);
  await assert.rejects(() => leaveWaitlistAction(fd({ id: UUID, sig: sigL })), (e: { url?: string }) => e.url === `/waitlist/leave?id=${UUID}&sig=${encodeURIComponent(sigL)}`);
  assert.match(flat(st.queries[0].q), /update waitlist set left_at = coalesce\(left_at, now\(\)\)/);

  // A confirmed entry keeps its answers when someone types the same address again (#125, inj-3)
  reset();
  st.rows.push([{ id: UUID, confirmed_at: new Date(), left_at: null }]);
  await w.joinWaitlist(brain, 'ann@example.com', { source: null, aiTools: 'chat', beta: true, betaUse: 'x' });
  const up = flat(st.queries[0].q);
  for (const c of ['consent_text', 'ai_tools', 'beta_use', 'beta_status']) {
    assert.match(up, new RegExp(`${c} = case when waitlist\\.confirmed_at is null then .* else waitlist\\.${c} end`), c);
  }
  // ...and the new answers wait as pending, confirmed from the member's email (#125)
  assert.match(up, /pending_at = case when waitlist\.confirmed_at is not null and \? then now\(\) else waitlist\.pending_at end/);
  assert.equal(st.emails.length, 0, 'the fake row has no pending time, so no email');
  reset();
  st.rows.push([{ id: UUID, confirmed_at: new Date(), left_at: null, pending_ms: '1796772568378' }]);
  await w.joinWaitlist(brain, 'ann@example.com', { source: null, aiTools: 'coding', beta: true, betaUse: 'My SaaS' });
  assert.equal(st.emails.length, 1);
  assert.match(st.emails[0].subject, /Confirm your changes on the Motiv Brain list/);
  assert.match(st.emails[0].body, /AI tools: coding\nApply for the beta: My SaaS/);
  const upUrl = /waitlist\/update\?id=([0-9a-f-]{36})&t=(\d+)&sig=([\w-]{32})/.exec(st.emails[0].body);
  assert.equal(upUrl![2], '1796772568378', 'the link names this request');
  assert.equal(upUrl![3], core.linkSignature(SECRET, 'waitlist-update', UUID, '1796772568378'));
  // An empty request: no email, and the pending change isn't touched
  reset();
  st.rows.push([{ id: UUID, confirmed_at: new Date(), left_at: null, pending_ms: '1796772568378' }]);
  await w.joinWaitlist(brain, 'ann@example.com', { source: null, aiTools: null, beta: false, betaUse: null });
  assert.equal(st.emails.length, 0);
  assert.equal(st.queries[0].values.filter((v) => v === false).length >= 4, true, 'changes flag is false');
  // Confirming the change: only the latest request, within CONFIRM_LINK_DAYS
  const tu = String(Date.now() - 1000);
  reset();
  st.rows.push([{ product: 'motiv-brain' }], [brain]);
  assert.deepEqual(await w.confirmWaitlistUpdate(UUID, core.linkSignature(SECRET, 'waitlist-update', UUID, tu), tu), { ok: true, name: 'Motiv Brain' });
  const ap = flat(st.queries[0].q);
  assert.match(ap, /beta_status = case when pending_beta and beta_status is null then 'applied' else beta_status end/);
  assert.match(ap, /floor\(extract\(epoch from pending_at\) \* 1000\)::bigint = \?/);
  reset();
  st.rows.push([]);
  assert.deepEqual(await w.confirmWaitlistUpdate(UUID, core.linkSignature(SECRET, 'waitlist-update', UUID, tu), tu), { ok: false, reason: 'replaced' });
  reset();
  assert.deepEqual(await w.confirmWaitlistUpdate(UUID, core.linkSignature(SECRET, 'waitlist-confirm', UUID, tu), tu), { ok: false, reason: 'invalid' }, 'a join link does not apply changes');
  assert.equal(st.queries.length, 0);
  assert.match(read('src/app/waitlist/update/page.tsx'), /robots: \{ index: false \}/);
  // Opening the emailed link applies nothing: the page only posts the button (scanners open links)
  const upd = read('src/app/waitlist/update/page.tsx');
  assert.doesNotMatch(upd, /confirmWaitlistUpdate\(/, 'the page does not apply the change on GET');
  assert.match(upd, /<form action=\{confirmWaitlistUpdateAction\}>/);
  assert.match(read('src/app/waitlist/actions.ts'), /export async function confirmWaitlistUpdateAction[\s\S]*confirmWaitlistUpdate\(/);

  // Notify the list: once, to confirmed members who haven't left, logged
  reset();
  st.rows.push([brain], [{ product: 'motiv-brain' }], [{ id: UUID, email: 'a@b.co' }, { id: UUID.replace('0b0f', '1b0f'), email: 'c@d.co' }], []);
  const n1 = await w.notifyLaunch('motiv-brain', 'Motiv Brain is available', 'It is here.', 'admin:me');
  assert.deepEqual(n1, { ok: true, sent: 2, failed: 0 });
  assert.match(flat(st.queries[2].q), /update waitlist set launch_mailed_at = now\(\)/, 'each member marked as their email goes (#125)');
  assert.match(flat(st.queries[3].q), /sent_count = sent_count \+ \?/);
  assert.match(flat(st.queries[1].q), /insert into waitlist_notices .* on conflict do nothing returning product/);
  assert.match(flat(st.queries[2].q), /confirmed_at is not null and left_at is null/);
  assert.equal(st.batches[0].length, 2);
  assert.ok(st.batches[0][0].text.includes(`waitlist/leave?id=${UUID}&sig=`), 'signed leave link in the notice');
  assert.ok(st.events.some((e) => (e as { kind: string }).kind === 'waitlist_notified'));
  reset();
  st.rows.push([brain], [], [{ n: 0 }]);
  assert.deepEqual(await w.notifyLaunch('motiv-brain', 's', 'b', 'admin:me'), { ok: false, reason: 'already_sent' }, 'a second send is refused');
  assert.equal(st.batches.length, 0);
  // After a failed batch, sending again reaches only those not yet notified (#125, edge-3)
  reset();
  st.rows.push([brain], [], [{ n: 1 }], [{ id: UUID, email: 'a@b.co' }], []);
  assert.deepEqual(await w.notifyLaunch('motiv-brain', 's', 'b', 'admin:me'), { ok: true, sent: 1, failed: 0 });
  assert.equal(st.batches[0].length, 1);

  // CSV export neutralises formulas
  reset();
  st.rows.push([{ email: '=cmd@x.co', created_at: new Date(T0), confirmed_at: null, left_at: null, source: '/', ai_tools: 'chat', beta_status: null, beta_use: '+1' }]);
  const csv = await w.waitlistCsv('motiv-brain');
  assert.match(csv, /^"email","joined"/);
  assert.match(csv, /"'=cmd@x\.co"/);
  assert.match(csv, /"'\+1"/);
}

// ---------- Wiring ----------
{
  const mig = read('netlify/database/migrations/043_product_launch.sql');
  assert.doesNotMatch(mig, /\bdrop\b|\brename\b|alter column/i, 'migration is additive, so the previous deploy still runs');
  for (const t of ['waitlist_products', 'waitlist_notices', 'product_updates', 'product_offers', 'reservations', 'product_licences', 'product_licence_devices']) {
    assert.match(mig, new RegExp(`create table if not exists ${t} `), t);
  }
  assert.match(mig, /primary key \(product, kind\)/, 'launch notice once per product');
  assert.match(mig, /'motiv-brain', 'brain_founder_lifetime', 19900, 199, 900, 9900, 29900, 'brain_beta_lifetime', 9900/, 'approved prices and cap');
  assert.match(mig, /'motiv-brain', 'Motiv Brain', 50/, '50 beta places');

  const m44 = read('netlify/database/migrations/044_hashed_links_and_keys.sql');
  assert.match(m44, /add column if not exists key_hash text unique/);
  assert.match(m44, /licence_key = null/, 'plain keys removed');
  assert.match(m44, /update waitlist set token = null/);
  assert.match(m44, /update reservations set cancel_token = null/);
  assert.doesNotMatch(m44, /\bdrop table\b|\bdrop column\b|\brename\b/i);
  assert.match(read('.env.example'), /LINK_SIGNING_SECRET=/);
  const licSrc = read('src/lib/server/launch/licences.ts');
  assert.match(licSrc, /where key_hash = \$\{keyHash\(key\)\}/, 'check-in looks up by hash');
  assert.doesNotMatch(licSrc, /insert into product_licences \(product, licence_key/, 'plain key never stored');

  const offer = flat(read('src/lib/server/launch/offer.ts'));
  assert.match(offer, /mode: 'setup'/, 'card saved, nothing charged');
  assert.match(offer, /allowed_payment_method_types: \['card'\]/, 'cards only for a later charge');
  assert.match(offer, /consent_collection: \{ terms_of_service: 'required' \}/);
  assert.match(offer, /Nothing is charged today/, 'consent text at checkout');
  assert.match(offer, /for update/, 'cap counted under a lock');
  assert.match(offer, /paymentMethods\.retrieve\(pm\)/, 'billing address copied from the card');
  assert.match(offer, /address: \{ line1:/, 'customer gets the address Stripe Tax needs');
  assert.match(offer, /idempotencyKey: `reservation-\$\{r\.id\}-invoice-\$\{price\.id\}-\$\{tax \? 'tax' : 'notax'\}`/, 'one invoice per reservation and settings, even on retry');
  assert.match(offer, /r\.invoice_id \? await s\.invoices\.retrieve\(r\.invoice_id\)/, 'an interrupted run reuses its invoice');
  assert.match(offer, /off_session: true/);
  assert.match(offer, /automatic_tax: \{ enabled: tax \}/, 'sales tax on the charge');
  assert.match(offer, /holdExpired\(/);
  assert.match(offer, /voidInvoice/);
  assert.match(offer, /status = 'project_cancelled'/);
  assert.match(offer, /paymentMethods\.detach/, 'cards removed on cancel');
  assert.match(offer, /If you no longer wish to receive/, 'announcement keeps a small cancel line');
  assert.doesNotMatch(offer, /postpone\(/i, 'no postpone');

  const hook = flat(read('src/app/api/stripe/webhook/route.ts'));
  assert.match(hook, /metadata\?\.kind === 'reservation'\) await onReservationCheckout/);
  assert.match(hook, /metadata\?\.kind === 'beta_offer'\) await onBetaCheckout/);
  assert.match(hook, /metadata\?\.kind === 'reservation'\) await onReservationInvoicePaid/);
  assert.match(hook, /revokeLicencesForPayment\(p, category\)/, 'refunds revoke licences, by payment or its invoice (#125)');

  const cancel = read('src/app/reserve/cancel/page.tsx');
  assert.match(cancel, /'use server'/, 'cancelling is a button (POST), not the link');
  assert.match(cancel, /robots: \{ index: false \}/);

  const tick = read('src/app/api/launch/tick/route.ts');
  assert.match(tick, /timingSafeEqual/);
  assert.match(tick, /LAUNCH_TICK_SECRET/);
  assert.match(read('netlify/functions/launch-tick.mts'), /schedule: '\*\/15 \* \* \* \*'/);
  assert.match(read('.env.example'), /LAUNCH_TICK_SECRET=/);

  const lic = read('src/lib/server/launch/licences.ts');
  assert.match(lic, /signProductLease/);
  assert.doesNotMatch(lic, /signLease\(/, 'Brain leases never use the Motiv lease format');
  assert.match(read('src/app/api/brain/v1/checkin/route.ts'), /normalizeLicenceKey\('motiv-brain'/);

  const beta = flat(read('src/lib/server/launch/beta.ts'));
  assert.match(beta, /if \(n >= p\.beta_places!\)/, 'approvals stop at the beta places');
  assert.match(beta, /confirmed_at is not null/, 'only confirmed emails');

  const admin = read('src/app/admin/launch/page.tsx');
  for (const a of ['notifyList', 'closeFounderOffer', 'cancelWholeProject', 'decideApplicant', 'postUpdate', 'saveProduct']) assert.match(admin, new RegExp(a), a);
  assert.match(read('src/app/admin/launch/csv/route.ts'), /isAdmin\(a\)/);
  assert.match(read('src/app/admin/launch/csv/route.ts'), /needsStepUp\(a\)/, 'export needs a recent sign-in');
  assert.match(read('src/app/api/launch/beta/route.ts'), /rateLimit\(`beta-buy:/);
  assert.match(read('src/components/AccountMenu.tsx'), /href: '\/admin\/launch'/);

  const updates = flat(read('src/lib/server/launch/updates.ts'));
  assert.match(updates, /new Map/, 'one copy per address');
  assert.match(updates, /left_at is null/, 'people who left are excluded');

  // Privacy: export and erasure cover the new records
  const data = flat(read('src/lib/privacy/data.ts'));
  assert.match(data, /consent_text, source, ai_tools, beta_use, beta_status/);
  assert.match(data, /reservations: await sql/);
  assert.match(data, /licences: await sql/);
  assert.match(data, /delete from reservations where .* status in \('cancelled', 'released', 'project_cancelled'\)/);
  assert.match(read('src/app/privacy/page.tsx'), /When you reserve a founder&apos;s place or join a beta/);

  // The page: Coming soon first, planned features, links
  assert.ok(existsSync('src/app/motiv/brain/page.tsx'));
  const page = read('src/app/motiv/brain/page.tsx');
  assert.match(page, /Coming soon/);
  assert.match(page, /source="\/motiv\/brain" askTools offerBeta/);
  assert.match(page, /action="\/api\/launch\/reserve"/);
  const content = await import('../src/content/brain.ts');
  const copy = JSON.stringify([content.brainWhat, content.brainPrivacy, content.brainTogether, content.brainFaq]);
  assert.doesNotMatch(copy + page, /available now|now available|out now/i, 'nothing described as available');
  assert.doesNotMatch(copy + page, /\b20\d\d\b/, 'no dates');
  // /motiv and /kits link to the Brain page through the shared block (#115)
  for (const p of ['src/app/motiv/page.tsx', 'src/app/kits/page.tsx']) assert.match(read(p), /<WorksWith current=/, `${p} shows the Works with block`);
  assert.match(read('src/components/WorksWith.tsx'), /href: '\/motiv\/brain'/, 'the block links to the Brain page');
}

console.log('launch tests passed');
