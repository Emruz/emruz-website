// Launch review fixes (#125): payments, licence delivery, launch emails and the launch job, privacy and
// waiting lists, against fakes for the database, Stripe and email. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const g = 'globalThis.__lr';
const SQL = `(strings, ...values) => { const q = strings.join('?'); ${g}.queries.push({ q, values }); const r = ${g}.rows.shift() ?? []; return r instanceof Error ? Promise.reject(r) : Promise.resolve(r); }`;
const FAKES: Record<string, string> = {
  'server-only': 'export {};',
  '../config': `export const SITE_URL = 'https://emruz.test';`,
  '../db': `export const db = () => { const f = ${SQL}; f.begin = async (fn) => fn(${SQL}); return f; };
    export const logEvent = async (kind, detail) => { ${g}.events.push({ kind, detail }); };
    export const rateLimit = async () => true;`,
  '../alerts': `export const securityEvent = async (kind, detail) => { ${g}.events.push({ kind: 'security:' + kind, detail }); };`,
  '../email': `export const sendEmail = async (to, subject, body, opts) => { if (${g}.emailFails) throw new Error('Resend down'); ${g}.emails.push({ to, subject, body, opts }); return 'send'; };
    export const sendEmailBatch = async (mails) => { ${g}.batches.push(mails); return ${g}.batchSends.length ? ${g}.batchSends.shift() : mails.length; };`,
  '../lease': `export const signingKey = () => ({ key: null, kid: 'k1' });`,
  '../accounts': `export const accountForEmail = async () => 'acct-new';`,
  '../settings': `export const siteSettings = async () => ({ stripeAutomaticTax: false, founder: { brain: { places: 199, until: '2099-12-31' }, brain_beta: { places: 50, until: '2099-12-31' } } });`,
  '../stripe': `export const stripe = () => ${g}.stripe;`,
  '../lifetime-holds': `export const completeHold = async () => ${g}.hold ?? 'held';
    export const refundIfOverPlaces = async (s, hold, sold, places) => { ${g}.overCalls.push({ hold, sold, places }); return hold === 'late' && sold > places; };
    export const holdPlace = async () => ${g}.holdResult === undefined ? { id: 'h1', until: new Date('2027-01-01T10:09:00Z') } : ${g}.holdResult;
    export const attachHold = async (id, s) => { ${g}.attached.push([id, s]); };
    export const dropHold = async () => {};
    export const holdText = (u) => 'held until ' + u.toISOString();`,
  // Emruz Suite (#140): the founder lifetime and its refunds, recorded here
  '../suite': `export const grantSuiteLifetime = async (r, invoice, pi) => { ${g}.events.push({ kind: 'suite_granted', detail: { id: r.id, invoice, pi } }); };
    export const revokeSuiteForInvoice = async (invoice) => { ${g}.events.push({ kind: 'suite_revoke_check', detail: { invoice } }); return 0; };`,
  // The active launches flag (#179): recorded, never written to .data
  './flag': `export const markLaunch = async (product, at) => { (globalThis.__flag ??= []).push({ product, from: at.toISOString() }); };`,
  '../waitlist': `export const waitlistProduct = async (key) => (key === 'motiv-brain' ? { key, name: 'Motiv Brain', active: true, beta_places: 50 } : null);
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

type Call = { name: string; args: unknown[] };
type St = {
  queries: { q: string; values: unknown[] }[]; rows: unknown[]; events: { kind: string; detail: Record<string, unknown> }[];
  emails: { to: string; subject: string; body: string; opts?: { kind?: string } }[]; batches: { to: string; subject: string; text: string }[][];
  batchSends: number[]; emailFails: boolean; stripe: unknown; calls: Call[];
  hold?: string; holdResult?: unknown; overCalls: { hold: string; sold: number; places: number }[]; attached: string[][];
};
const st = {} as St;
(globalThis as unknown as { __lr: St }).__lr = st;
process.env.LINK_SIGNING_SECRET = 'test-link-signing-secret-0123456789abcdef';
const flat = (s: string) => s.replace(/\s+/g, ' ');
const q = (re: RegExp) => st.queries.find((x) => re.test(flat(x.q)));
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/** A Stripe fake: each method records its call and answers from `answers` (a value, an Error, or a list used in order). */
function stripeFake(answers: Record<string, unknown>) {
  const call = (name: string) => async (...args: unknown[]) => {
    st.calls.push({ name, args });
    let a = answers[name];
    if (Array.isArray(a)) a = a.shift();
    if (a instanceof Error) throw a;
    return a;
  };
  const group = (names: string[], prefix: string) => Object.fromEntries(names.map((n) => [n, call(`${prefix}.${n}`)]));
  return {
    setupIntents: group(['retrieve'], 'setupIntents'),
    paymentMethods: group(['retrieve', 'detach'], 'paymentMethods'),
    customers: group(['update'], 'customers'),
    prices: group(['list'], 'prices'),
    invoices: group(['create', 'retrieve', 'finalizeInvoice', 'pay', 'voidInvoice', 'del'], 'invoices'),
    invoiceItems: group(['create'], 'invoiceItems'),
    invoicePayments: group(['list'], 'invoicePayments'),
    refunds: group(['create'], 'refunds'),
    checkout: { sessions: group(['create'], 'checkout.sessions') },
  };
}
const reset = (answers: Record<string, unknown> = {}) =>
  Object.assign(st, { queries: [], rows: [], events: [], emails: [], batches: [], batchSends: [], emailFails: false, calls: [], stripe: stripeFake(answers), hold: undefined, holdResult: undefined, overCalls: [], attached: [] });
reset();

const core = await import('../src/lib/server/launch/core.ts');
const offer = await import('../src/lib/server/launch/offer.ts');
const beta = await import('../src/lib/server/launch/beta.ts');
const upd = await import('../src/lib/server/launch/updates.ts');
const DAY = core.DAY;
const NOW = Date.now();
const launched = {
  product: 'motiv-brain', founder_key: 'brain_founder_lifetime', founder_cents: 19900, is_open: false, closed_at: new Date(NOW - 8 * DAY),
  charge_at: new Date(NOW - DAY), cancelled_at: null, beta_key: null, beta_cents: null, beta_window_days: 14, launch_sent_at: null, beta_reminded_at: null,
  announce_subject: 'Motiv Brain is here', announce_body: 'Ready.',
};
const price = (unit: number) => ({ data: [{ id: 'price_1', type: 'one_time', currency: 'usd', unit_amount: unit }] });

// ---------- Pure helpers ----------
{
  // mapLimit: never more than the limit at once, results in order
  let running = 0;
  let peak = 0;
  const out = await core.mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
    running++;
    peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 2));
    running--;
    return n * 2;
  });
  assert.deepEqual(out, [2, 4, 6, 8, 10, 12, 14]);
  assert.equal(peak, 3);

  // sendInChunks: marks as it goes; a failed batch is unmarked and stops the run
  const pending = Array.from({ length: 250 }, (_, i) => ({ id: `r${i}` }));
  const unclaimed: string[][] = [];
  const sends = [100, 0];
  const r = await core.sendInChunks({
    claim: async (n) => pending.splice(0, n),
    unclaim: async (ids) => unclaimed.push(ids),
    mail: (x) => ({ to: `${x.id}@b.co`, subject: 's', text: 't' }),
    send: async (m) => (sends.length ? sends.shift()! : m.length),
  });
  assert.deepEqual(r, { sent: 100, failed: 100 });
  assert.equal(unclaimed[0].length, 100, 'the failed batch is unmarked for a retry');
  assert.equal(pending.length, 50, 'stops at the first failure');
  // A throwing send counts as failed; `more` stops it
  const r2 = await core.sendInChunks({
    claim: async () => [{ id: 'a' }], unclaim: async () => 0, mail: () => ({ to: 'a', subject: 's', text: 't' }),
    send: async () => { throw new Error('x'); },
  });
  assert.deepEqual(r2, { sent: 0, failed: 1 });
  const r3 = await core.sendInChunks({
    claim: async () => { throw new Error('not called'); }, unclaim: async () => 0, mail: () => ({ to: '', subject: '', text: '' }),
    send: async () => 0, more: () => false,
  });
  assert.deepEqual(r3, { sent: 0, failed: 0 });

  // Timed confirmation links
  assert.equal(core.confirmLinkFresh(String(NOW - DAY), NOW), true);
  assert.equal(core.confirmLinkFresh(String(NOW - core.CONFIRM_LINK_DAYS * DAY - 1), NOW), false);
  assert.equal(core.confirmLinkFresh(String(NOW + DAY), NOW), false, 'not from the future');
  assert.equal(core.linkValid('s'.repeat(32), 'waitlist-confirm', '0b0f9a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b', 'x'.repeat(32), '12ab'), false, 'time must be digits');
}

// ---------- Reservation checkout (inj-1, logic-6, edge-7, edge-11) ----------
{
  const session = (o: Record<string, unknown> = {}) => ({
    id: 'cs_2', created: Math.floor(NOW / 1000), metadata: { product: 'motiv-brain', kind: 'reservation' }, customer: 'cus_2', setup_intent: 'seti_2',
    customer_details: { email: 'Ann@B.co', name: 'Ann' }, client_reference_id: null, ...o,
  });
  const answers = () => ({
    'setupIntents.retrieve': { payment_method: 'pm_new', customer: 'cus_2' },
    'paymentMethods.retrieve': { billing_details: { address: { country: 'US' }, name: 'Ann' } },
    'customers.update': {},
    'paymentMethods.detach': {},
  });
  const offerRow = { ...launched, is_open: true, closed_at: null, charge_at: null };
  const holder = { id: 'res1', status: 'reserved', account_id: 'acct-ann', stripe_payment_method_id: 'pm_old' };
  const detached = () => st.calls.filter((c) => c.name === 'paymentMethods.detach').map((c) => c.args[0]);

  // Signed out, an email that already holds a place: nothing changes, the new card is removed
  reset(answers());
  st.rows.push([offerRow], [], [holder]);
  await offer.onReservationCheckout(session() as never);
  assert.ok(!q(/update reservations set stripe_payment_method_id/), 'the saved card is not replaced');
  assert.deepEqual(detached(), ['pm_new'], 'only the new card is removed');
  assert.match(st.emails[0].subject, /already reserved/);
  assert.match(flat(q(/from reservations where product = \? and lower\(email\) = \?/)!.q), /status = any\(\?\)/, 'any place-holding status counts');

  // Another account with the same email: the same
  reset(answers());
  st.rows.push([offerRow], [], [holder]);
  await offer.onReservationCheckout(session({ client_reference_id: 'acct-other' }) as never);
  assert.ok(!q(/update reservations set stripe_payment_method_id/));

  // The signed-in owner: card replaced, old card removed
  reset(answers());
  st.rows.push([offerRow], [], [holder], []);
  await offer.onReservationCheckout(session({ client_reference_id: 'acct-ann' }) as never);
  assert.ok(q(/update reservations set stripe_payment_method_id/));
  assert.deepEqual(detached(), ['pm_old']);

  // Closed mid-checkout: its own message, not "places taken"
  reset(answers());
  st.rows.push([{ ...offerRow, is_open: false }], [], [], [{ n: 0 }], [{ id: 'res2' }]);
  await offer.onReservationCheckout(session() as never);
  assert.match(st.emails[0].subject, /offer has closed/);
  assert.equal(q(/insert into reservations/)!.values[4], 'released');

  // Reserved, but the email fails: no throw, so Stripe doesn't retry into the duplicate path
  reset(answers());
  st.emailFails = true;
  st.rows.push([offerRow], [], [], [{ n: 0 }], [{ id: 'res3' }]);
  await offer.onReservationCheckout(session() as never);
  assert.ok(st.events.some((e) => e.kind === 'reservation_made'));

  // Cancelling: the email failing after the cancel doesn't show an error
  reset({ 'paymentMethods.detach': {} });
  st.emailFails = true;
  const RID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  st.rows.push([{ id: RID, product: 'motiv-brain', email: 'a@b.co', stripe_payment_method_id: 'pm_1' }]);
  const sig = core.linkSignature(process.env.LINK_SIGNING_SECRET!, 'reservation-cancel', RID);
  assert.deepEqual(await offer.cancelReservation(RID, sig), { ok: true, name: 'Motiv Brain' });
}

// ---------- Launch job: charging (logic-1, edge-4, edge-5, sens-7) ----------
const chargeRow = (o: Record<string, unknown> = {}) => ({
  id: 'res1', product: 'motiv-brain', price_cents: 19900, stripe_customer_id: 'cus_1', stripe_payment_method_id: 'pm_1', invoice_id: null, ...o,
});
{
  // The founder price is missing or changed: nothing is claimed or counted, charges pause with an alert (Ship A review, edge-A3)
  reset({ 'prices.list': price(24900) });
  st.rows.push([launched], [], []);
  const paused = await offer.runLaunchTick(NOW);
  assert.equal(paused.charged + paused.failed, 0);
  assert.ok(!q(/set status = 'charging'/), 'no reservation claimed, so none moves toward payment_due');
  assert.ok(st.events.some((e) => e.kind === 'security:founder_price_problem'));

  // A reservation locked at another price than the Stripe price: refused, counted, error kept
  reset({ 'prices.list': price(19900) });
  st.rows.push([launched], [chargeRow({ price_cents: 14900 })], [{ charge_attempts: 1, invoice_id: null }], [], []);
  const out = await offer.runLaunchTick(NOW);
  assert.equal(out.charged, 0);
  assert.equal(out.failed, 1);
  assert.ok(!st.calls.some((c) => c.name === 'invoices.create'), 'no invoice at a different price');
  assert.match(String(q(/charge_attempts = charge_attempts \+ 1/)!.values[0]), /locked at 14900/);
  const claim = flat(q(/set status = 'charging'/)!.q);
  assert.match(claim, /r\.notice_sent_at is not null and r\.notice_sent_at <= now\(\) - make_interval\(days => \?\)/, 'charged only NOTICE_DAYS after its own notice');
  assert.match(claim, /p\.cancelled_at is null and p\.charge_at <= now\(\)/, 'never after a project cancel');
  assert.equal(st.calls.filter((c) => c.name === 'prices.list').length, 1, 'price fetched once per offer');

  // Last allowed failure: moves to payment_due, no email when there's no invoice to pay
  reset({ 'prices.list': price(19900) });
  st.rows.push([launched], [chargeRow({ price_cents: 14900 })], [{ charge_attempts: core.MAX_CHARGE_ATTEMPTS, invoice_id: null }], [], [], []);
  await offer.runLaunchTick(NOW);
  assert.ok(q(/set status = 'payment_due', payment_due_since = coalesce\(payment_due_since, now\(\)\) where id = \? and status = 'charging'/));
  assert.ok(st.events.some((e) => e.kind === 'reservation_charge_failed'));
  assert.equal(st.emails.length, 0);

  // A matching price charges as before and issues the licence
  reset({
    'prices.list': price(19900), 'invoices.create': { id: 'in_1', status: 'draft' }, 'invoiceItems.create': {},
    'invoices.finalizeInvoice': { id: 'in_1', status: 'open' }, 'invoices.pay': { id: 'in_1', status: 'paid' }, 'invoicePayments.list': { data: [] },
  });
  st.rows.push([launched], [chargeRow()], [], [{ id: 'res1', product: 'motiv-brain', email: 'a@b.co', account_id: null }], [], [{ id: 'l1' }], [], []);
  assert.equal((await offer.runLaunchTick(NOW)).charged, 1);
  assert.match(st.emails[0].subject, /Your Motiv Brain licence/);

  // No time left: nothing claimed
  reset({ 'prices.list': price(19900) });
  st.rows.push([launched]);
  await offer.runLaunchTick(NOW, 0);
  assert.equal(st.queries.length, 1);

  // Stripe down: each offer pauses its charges this tick and the next offer is still tried (Ship A review, edge-A7)
  reset({ 'prices.list': [new Error('Stripe down'), new Error('Stripe down')] });
  st.rows.push([launched, { ...launched, product: 'other' }]);
  await offer.runLaunchTick(NOW);
  assert.equal(st.calls.filter((c) => c.name === 'prices.list').length, 2, 'both offers tried');
  assert.ok(!q(/set status = 'charging'/), 'nothing claimed without a price');
}

// ---------- Launch job: releasing and licences (logic-2, edge-1) ----------
{
  const hold = { id: 'res1', email: 'a@b.co', invoice_id: 'in_1', payment_due_since: new Date(NOW - 20 * DAY) };
  // The void fails and the invoice turns out paid: no release, the licence is issued
  reset({
    'prices.list': price(19900), 'invoices.retrieve': [{ id: 'in_1', status: 'open' }, { id: 'in_1', status: 'paid' }],
    'invoices.voidInvoice': new Error('network'), 'invoicePayments.list': { data: [] },
  });
  st.rows.push([launched], [], [hold], [{ id: 'res1', product: 'motiv-brain', email: 'a@b.co', account_id: null }], [], [{ id: 'l1' }], []);
  assert.equal((await offer.runLaunchTick(NOW)).released, 0);
  assert.ok(!q(/set status = 'released'/), 'not released');
  assert.match(st.emails[0].subject, /Your Motiv Brain licence/);
  assert.ok(q(/status = 'payment_due' and invoice_url is not null/), 'holds nobody could pay wait for the admin');

  // The void fails and the invoice is still open: kept for the next run
  reset({ 'prices.list': price(19900), 'invoices.retrieve': [{ id: 'in_1', status: 'open' }, { id: 'in_1', status: 'open' }], 'invoices.voidInvoice': new Error('network') });
  st.rows.push([launched], [], [hold], []);
  assert.equal((await offer.runLaunchTick(NOW)).released, 0);
  assert.ok(!q(/set status = 'released'/));

  // Voided: released
  reset({ 'prices.list': price(19900), 'invoices.retrieve': { id: 'in_1', status: 'open' }, 'invoices.voidInvoice': {} });
  st.rows.push([launched], [], [hold], [{ id: 'res1' }], []);
  assert.equal((await offer.runLaunchTick(NOW)).released, 1);

  // Paid with no licence (an earlier run failed): issued by the job; a failed email is logged, not thrown
  reset({ 'prices.list': price(19900), 'invoicePayments.list': { data: [] } });
  st.emailFails = true;
  st.rows.push([launched], [], [], [{ id: 'res1', product: 'motiv-brain', email: 'a@b.co', account_id: null, invoice_id: 'in_1' }], [], [{ id: 'l1' }]);
  assert.equal((await offer.runLaunchTick(NOW)).licences, 1);
  assert.match(flat(q(/not exists \(select 1 from product_licences l where l\.reservation_id = r\.id\)/)!.q), /status = 'paid'/);
  assert.ok(st.events.some((e) => e.kind === 'licence_email_failed'), 'the admin can send a new key');
  assert.match(flat(q(/insert into product_licences/)!.q), /on conflict do nothing/, 'one licence per reservation, by unique index');
}

// ---------- Announcement and project cancel (edge-2, edge-6, sens-7) ----------
{
  const open = { ...launched, is_open: true, closed_at: null, charge_at: null };
  reset();
  st.batchSends = [0];
  st.rows.push([open], [{ ...open, closed_at: new Date(), charge_at: new Date(NOW + 7 * DAY) }], [], [{ id: 'r1', email: 'a@b.co' }], [], [{ n: 1 }]);
  assert.deepEqual(await offer.closeOffer('motiv-brain', 'Here', 'Ready.', 'admin:me'), { ok: true, sent: 0, failed: 1, unsent: 1 }, 'the admin sees what failed');
  const flagged = (globalThis as unknown as { __flag?: { product: string; from: string }[] }).__flag ?? [];
  assert.equal(flagged.at(-1)?.product, 'motiv-brain', 'closing an offer sets the launch flag (#179)');
  assert.match(flat(st.queries[1].q), /announce_subject = \?, announce_body = \?/, 'kept for a resend');
  assert.ok(q(/update reservations set notice_sent_at = null where id = any\(\?\) and notice_sent_at = 'infinity'/), 'unmarked, so the card waits');
  // Claimed rows are 'infinity' (never due) until their email has gone (Ship A review, logic-A6)
  assert.match(flat(q(/set notice_sent_at = 'infinity'/)!.q), /notice_sent_at is null or notice_sent_at = 'infinity'/);
  assert.ok(!q(/set notice_sent_at = now\(\)/), 'a failed batch is never marked as announced');

  reset();
  st.rows.push([{ ...launched, charge_at: new Date(NOW + DAY) }], [{ id: 'r1', email: 'a@b.co' }], [], [{ n: 0 }]);
  assert.deepEqual(await offer.resendAnnouncement('motiv-brain', 'admin:me'), { ok: true, sent: 1, failed: 0, unsent: 0 });
  assert.deepEqual(q(/set notice_sent_at = now\(\) where id = any\(\?\) and notice_sent_at = 'infinity'/)!.values[0], ['r1'], 'marked once the email went');
  assert.equal(st.batches[0][0].subject, 'Motiv Brain is here', 'same announcement');
  assert.match(st.batches[0][0].text, /reserve\/cancel\?id=r1/);

  reset();
  st.rows.push([open]);
  assert.equal(((await offer.resendAnnouncement('motiv-brain', 'admin:me')) as { error: string }).error, 'The announcement is sent when the offer closes.');

  // Project cancelled: conditional on the charge time, cards removed in steps, rows marked
  reset({
    'paymentMethods.detach': [{}, Object.assign(new Error('gone'), { type: 'StripeInvalidRequestError' }), Object.assign(new Error('down'), { type: 'StripeAPIError' })],
  });
  const closing = { ...launched, charge_at: new Date(NOW + DAY) };
  st.rows.push(
    [closing], [{ product: 'motiv-brain' }], [{ n: 3 }],
    [{ id: 'a', email: 'a@b.co', stripe_payment_method_id: 'pm_a' }, { id: 'b', email: 'b@b.co', stripe_payment_method_id: 'pm_b' }, { id: 'c', email: 'c@b.co', stripe_payment_method_id: 'pm_c' }],
    [], [{ n: 1 }],
  );
  assert.deepEqual(await offer.cancelProject('motiv-brain', 'admin:me'), { ok: true, removed: 2, left: 1 });
  assert.match(flat(st.queries[1].q), /cancelled_at is null and \(charge_at is null or charge_at > now\(\)\)/, 'no cancel once charges start');
  assert.deepEqual(q(/set stripe_payment_method_id = null/)!.values[0], ['a', 'b'], 'only removed cards are marked');
  assert.deepEqual(st.batches[0].map((m) => m.to), ['a@b.co', 'b@b.co']);

  // Running it again finishes the rest
  reset({ 'paymentMethods.detach': {} });
  st.rows.push([{ ...closing, cancelled_at: new Date() }], [{ n: 1 }], [{ id: 'c', email: 'c@b.co', stripe_payment_method_id: 'pm_c' }], [], [], [{ n: 0 }]);
  assert.deepEqual(await offer.cancelProject('motiv-brain', 'admin:me'), { ok: true, removed: 1, left: 0 });

  // Charges started between the read and the cancel
  reset();
  st.rows.push([closing], []);
  assert.equal(((await offer.cancelProject('motiv-brain', 'admin:me')) as { error: string }).error, 'Charges have started; refund in Stripe instead.');
}

// ---------- Beta offer payments and refunds (logic-3, logic-4, logic-5, edge-1) ----------
{
  const betaSession = (id: string, pi: string) => ({ id, payment_status: 'paid', payment_intent: pi, metadata: { licence: 'l1', product: 'motiv-brain' } });
  // A second payment for a licence already lifetime is refunded, not applied
  reset({ 'refunds.create': {} });
  st.rows.push([{ email: 'a@b.co', key_last4: 'ABCD', kind: 'lifetime', checkout_session: 'cs_1' }]);
  await beta.onBetaCheckout(betaSession('cs_2', 'pi_2') as never);
  assert.deepEqual(st.calls.find((c) => c.name === 'refunds.create')!.args, [{ payment_intent: 'pi_2' }, { idempotencyKey: 'beta-offer-repeat-cs_2' }]);
  assert.ok(!q(/update product_licences set kind = 'lifetime'/));
  // Two checkouts racing: the upgrade only applies to a beta licence, so the second is refunded
  reset({ 'refunds.create': {} });
  st.rows.push([{ email: 'a@b.co', key_last4: 'ABCD', kind: 'beta', checkout_session: null }], []);
  await beta.onBetaCheckout(betaSession('cs_3', 'pi_3') as never);
  assert.match(flat(q(/update product_licences set kind = 'lifetime'/)!.q), /where id = \? and kind = 'beta'/);
  assert.ok(st.calls.some((c) => c.name === 'refunds.create'));
  // First payment: upgraded; the email failing doesn't throw
  reset();
  st.emailFails = true;
  st.rows.push([{ email: 'a@b.co', key_last4: 'ABCD', kind: 'beta', checkout_session: null }], [{ id: 'l1' }]);
  await beta.onBetaCheckout(betaSession('cs_4', 'pi_4') as never);
  assert.ok(st.events.some((e) => e.kind === 'licence_upgraded'));

  // Cards only, and a delayed payment would be handled too
  assert.match(read('src/lib/server/launch/beta.ts'), /mode: 'payment',\s+\/\/[^\n]*\n\s+allowed_payment_method_types: \['card'\]/);
  assert.match(read('src/app/api/stripe/webhook/route.ts'), /async_payment_succeeded':[\s\S]*?kind === 'beta_offer'\) await onBetaCheckout/);

  // Refunds revoke founder licences through the invoice when the payment intent isn't on the licence
  reset({ 'invoicePayments.list': { data: [{ invoice: 'in_9' }] } });
  st.rows.push([], [{ id: 'l9', email: 'a@b.co', product: 'motiv-brain' }]);
  assert.equal(await offer.revokeLicencesForPayment('pi_9', 'refund'), 1);
  assert.deepEqual(st.calls[0].args[0], { payment: { type: 'payment_intent', payment_intent: 'pi_9' }, limit: 1 });
  assert.ok(st.queries[1].values.includes('in_9'));
  reset();
  assert.equal(await offer.revokeLicencesForPayment(null, 'refund'), 0);

  // A late beta payment past the places is refunded, not applied (#125, sens-4)
  reset();
  st.hold = 'late';
  st.rows.push([{ email: 'a@b.co', key_last4: 'ABCD', kind: 'beta', checkout_session: null }], [{ n: 50 }]);
  await beta.onBetaCheckout(betaSession('cs_5', 'pi_5') as never);
  assert.deepEqual(st.overCalls, [{ hold: 'late', sold: 51, places: 50 }], 'counted with this payment');
  assert.ok(!q(/update product_licences set kind = 'lifetime'/), 'not upgraded');
  // Inside its hold: applied as usual
  reset();
  st.rows.push([{ email: 'a@b.co', key_last4: 'ABCD', kind: 'beta', checkout_session: null }], [{ id: 'l1' }]);
  await beta.onBetaCheckout(betaSession('cs_6', 'pi_6') as never);
  assert.ok(q(/update product_licences set kind = 'lifetime'/));

  // Approving a tester whose licence email fails says so
  reset();
  st.emailFails = true;
  st.rows.push([], [], [{ n: 0 }], [{ email: 'a@b.co' }], [{ id: 'l2' }]);
  assert.match(String(await beta.approveApplicant('motiv-brain', 'w1', 'admin:me')), /license email to a@b\.co failed/);
}

// ---------- Privacy (logic-7) ----------
{
  reset();
  st.rows.push([{ email: 'gone@b.co' }], [{ email: 'gone@b.co' }, { email: 'kept@b.co' }]);
  const r = await upd.updateRecipients('motiv-brain', ['founders']);
  assert.deepEqual(r.map((x) => x.email), ['kept@b.co'], 'a delete or opt-out request stops updates');
  assert.match(flat(st.queries[0].q), /kind in \('delete', 'opt_out'\) and status in \('open', 'in_progress', 'completed'\)/);
  const data = flat(read('src/lib/privacy/data.ts'));
  assert.match(data, /licence_devices: await sql`select/, 'devices exported');
  assert.match(data, /delete from product_licence_devices where licence_id in/, 'devices erased');
  assert.match(data, /delete from product_licences where .* and kind = 'beta'`/, 'beta licences erased; lifetime kept as purchases');
}

// ---------- Small: pages, admin, migration (inj-2, inj-4) ----------
{
  assert.match(read('src/app/motiv/brain/page.tsx'), /Object\.hasOwn\(RESERVE_ERRORS, reserve\)/);
  assert.match(read('src/app/reserve/beta/page.tsx'), /Object\.hasOwn\(ERR, err\)/);
  const actions = read('src/app/admin/launch/actions.ts');
  const pf = actions.slice(actions.indexOf('async function productFrom'));
  assert.ok(pf.indexOf('await admin(') < pf.indexOf('waitlistProduct('), 'admin check before the product lookup');
  assert.doesNotMatch(actions, /await productFrom\(form\);\n\s+const actor = await admin\(/);
  const mig = read('netlify/database/migrations/046_launch_review.sql');
  assert.doesNotMatch(mig, /\bdrop\b|\brename\b|alter column/i, 'additive, so a rollback works');
  assert.match(mig, /create unique index if not exists product_licences_reservation_uniq/);
}

console.log('launch review tests passed');
