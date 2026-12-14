// Founder lifetime checkout holds (#125, sens-4): a place is held for 9 minutes while the buyer pays,
// the next checkout closes the Stripe sessions of ended holds, and a late payment past the places is refunded.
// Run: npm test
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const g = 'globalThis.__lh';
const SQL = `(strings, ...values) => { ${g}.queries.push({ q: strings.join('?'), values }); return Promise.resolve(${g}.rows.shift() ?? []); }`;
const FAKES: Record<string, string> = {
  'server-only': 'export {};',
  './db': `export const db = () => { const f = ${SQL}; f.begin = async (fn) => fn(${SQL}); return f; };
    export const logEvent = async (kind, detail) => { ${g}.events.push({ kind, detail }); };`,
  './email': `export const sendEmail = async (to, subject, body) => { ${g}.emails.push({ to, subject, body }); };`,
  './stripe': `export const stripe = () => ${g}.stripe;`,
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec in FAKES && (spec === 'server-only' || ctx.parentURL?.includes('/src/lib/server/lifetime-holds'))) return fake(FAKES[spec]);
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
  stripe: unknown; calls: { name: string; args: unknown[] }[];
};
const st = {} as St;
(globalThis as unknown as { __lh: St }).__lh = st;
const flat = (s: string) => s.replace(/\s+/g, ' ');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const reset = (stripe: Record<string, (...a: unknown[]) => unknown> = {}) => {
  const rec = (name: string) => async (...args: unknown[]) => {
    st.calls.push({ name, args });
    return stripe[name] ? stripe[name](...args) : {};
  };
  Object.assign(st, {
    queries: [], rows: [], events: [], emails: [], calls: [],
    stripe: { refunds: { create: rec('refunds.create') }, checkout: { sessions: { expire: rec('sessions.expire'), retrieve: rec('sessions.retrieve') } } },
  });
};
reset();

const core = await import('../src/lib/server/lifetime-holds-core.ts');
const h = await import('../src/lib/server/lifetime-holds.ts');

// ---------- Text and time ----------
assert.equal(core.HOLD_MINUTES, 9);
assert.equal(core.holdText(new Date('2027-01-01T15:47:30Z')), 'Your founder place is held for 9 minutes, until 15:47 UTC. Complete payment by then. If you pay later and the last places have sold, we refund you in full automatically.');

// ---------- Holding a place ----------
{
  // Sold plus held leaves a place: held, under a lock per offer
  reset();
  // Room for everyone, ended checkouts included: nothing is closed at Stripe
  st.rows.push([], [{ held: 1, ended: 3 }], [{ id: 'h1', expires_at: new Date('2027-01-01T10:09:00Z') }]);
  const counted: string[] = [];
  const hold = await h.holdPlace('motiv', 152, async () => (counted.push('sold'), 140));
  assert.deepEqual(hold, { id: 'h1', until: new Date('2027-01-01T10:09:00Z') });
  assert.match(flat(st.queries[0].q), /pg_advisory_xact_lock\(hashtext\(\?\)\)/);
  assert.equal(st.queries[0].values[0], 'lifetime-hold:motiv');
  assert.deepEqual(counted, ['sold'], 'sold counted under the lock');
  assert.match(flat(st.queries[1].q), /filter \(where expires_at > now\(\)\).* as held.*filter \(where expires_at <= now\(\)\).* as ended/);
  assert.match(flat(st.queries[2].q), /make_interval\(mins => \?\)/);
  assert.equal(st.queries[2].values[1], 9);
  assert.equal(st.calls.length + st.queries.length, 3, 'no Stripe call, no closing query');

  // 150 sold, 1 held, 2 ended of 152: the new order needs 2 of the ended checkouts closed, oldest first
  reset();
  st.rows.push([], [{ held: 1, ended: 2 }], [{ id: 'h2', expires_at: new Date() }], [{ id: 'old1', checkout_session: 'cs_old1' }, { id: 'old2', checkout_session: 'cs_old2' }]);
  assert.ok(await h.holdPlace('motiv', 152, async () => 150));
  assert.equal(st.queries[3].values.at(-1), 2, 'just enough');
  assert.deepEqual(st.calls.map((c) => c.args[0]), ['cs_old1', 'cs_old2']);

  assert.equal(core.closeNeeded(140, 1, 3, 152), 0);
  assert.equal(core.closeNeeded(150, 0, 1, 152), 0, 'the new order and the late one both fit');
  assert.equal(core.closeNeeded(150, 1, 2, 152), 2);
  assert.equal(core.closeNeeded(151, 0, 5, 152), 5);

  // 150 sold and 2 held of 152: none left
  reset();
  st.rows.push([], [{ held: 2, ended: 4 }]);
  assert.equal(await h.holdPlace('kits', 152, async () => 150), null);
  assert.equal(st.queries.length, 2, 'nothing inserted');
  assert.equal(st.calls.length, 0, 'no checkout closed for an order that is refused');
}

// ---------- Completing ----------
{
  reset();
  st.rows.push([{ on_time: true }]);
  assert.equal(await h.completeHold('cs_1'), 'held');
  assert.match(flat(st.queries[0].q), /released_at is null and completed_at <= expires_at \+ make_interval\(mins => \?\)/, 'on time, allowing for webhook delay');
  reset();
  st.rows.push([{ on_time: false }]);
  assert.equal(await h.completeHold('cs_1'), 'late', 'after its hold');
  reset();
  st.rows.push([]);
  assert.equal(await h.completeHold('cs_1'), 'late', 'no hold: begun before holds existed');

  const session = { id: 'cs_9', payment_intent: 'pi_9', customer_details: { email: 'a@b.co' } } as never;
  reset();
  assert.equal(await h.refundIfOverPlaces(session, 'held', 153, 152, 'Motiv Pro lifetime'), false, 'a held place is never refunded');
  st.rows.push([{ open: 0 }]);
  assert.equal(await h.refundIfOverPlaces(session, 'late', 152, 152, 'Motiv Pro lifetime'), false, 'late but within the places');
  assert.equal(st.calls.length, 0);
  // Ship A review, logic-A2: places held by buyers still checking out count for a late payment
  assert.match(st.queries.at(-1)!.q, /expires_at > now\(\)/);
  st.rows.push([{ open: 1 }]);
  assert.equal(await h.refundIfOverPlaces({ ...session, id: 'cs_8', payment_intent: 'pi_8' } as never, 'late', 152, 152, 'Motiv Pro lifetime'), true, 'late, and an open hold claims the last place');
  assert.deepEqual(st.calls[0].args, [{ payment_intent: 'pi_8' }, { idempotencyKey: 'lifetime-over-places-cs_8' }]);
  reset();
  assert.equal(await h.refundIfOverPlaces(session, 'late', 153, 152, 'Motiv Pro lifetime'), true);
  assert.deepEqual(st.calls[0].args, [{ payment_intent: 'pi_9' }, { idempotencyKey: 'lifetime-over-places-cs_9' }]);
  assert.match(st.emails[0].subject, /Motiv Pro lifetime payment is refunded/);
  assert.ok(st.events.some((e) => e.kind === 'lifetime_over_places_refunded'));
}

// ---------- Closing ended holds ----------
{
  reset({
    'sessions.expire': (id) => { if (id === 'cs_paid' || id === 'cs_down' || id === 'cs_gone') throw new Error('not open'); return {}; },
    'sessions.retrieve': (id) => ({ status: id === 'cs_paid' ? 'complete' : id === 'cs_gone' ? 'expired' : 'open' }),
  });
  st.rows.push(
    [{ id: 'a', checkout_session: 'cs_open' }, { id: 'b', checkout_session: 'cs_paid' }, { id: 'c', checkout_session: 'cs_down' }, { id: 'd', checkout_session: 'cs_gone' }, { id: 'e', checkout_session: null }],
  );
  assert.deepEqual(await h.expireHolds('motiv'), { closed: 3, completed: 1 });
  assert.equal(st.queries[0].values[0], 'motiv');
  const released = st.queries.filter((x) => /set released_at = now\(\)/.test(x.q)).map((x) => x.values[0]);
  assert.deepEqual(released, ['a', 'd', 'e'], 'closed, already expired, or never reached Stripe');
  assert.ok(st.queries.some((x) => /set completed_at = coalesce/.test(x.q) && x.values[0] === 'b'), 'paid meanwhile: left to its webhook, counted as sold');
  // cs_down: Stripe failed, retried by the next checkout
}

// ---------- Wiring ----------
{
  const motiv = read('src/app/api/motiv/checkout/route.ts');
  assert.match(motiv, /holdPlace\('motiv', settings\.founder\.motiv\.places, motivLifetimesSold\)/);
  assert.match(motiv, /custom_text: \{ submit: \{ message: holdText\(hold\.until\) \} \}/, 'the deadline shows on Stripe\'s page');
  assert.match(motiv, /lifetime=held#plans/);
  assert.match(motiv, /dropHold\(hold\.id\)/, 'a failed checkout gives the place back');
  assert.match(motiv, /attachHold\(hold\.id, session\.id\)/);
  const kits = read('src/app/api/kits/checkout/route.ts');
  assert.match(kits, /holdPlace\('kits', \(await siteSettings\(\)\)\.founder\.kits\.places, kitLifetimesSold\)/);
  assert.match(kits, /notice=lifetime_held/);
  assert.match(read('src/lib/server/launch/beta.ts'), /holdPlace\('brain_beta'/);
  assert.match(read('src/lib/server/stripe.ts'), /completeHold\(session\.id\)[\s\S]*refundIfOverPlaces\(session, hold, offer\.sold, offer\.places/);
  assert.match(read('src/lib/server/kits/sales.ts'), /completeHold\(session\.id\)[\s\S]*refundIfOverPlaces\(session, hold, offer\.sold, offer\.cap/);
  // Ship A review, logic-A1: a retried lifetime webhook still reaches the hold and refund step
  for (const f of ['src/lib/server/stripe.ts', 'src/lib/server/kits/sales.ts']) assert.match(read(f), /if \(!rows\.length && plan !== 'lifetime'\) return;/, f);
  // Ship A review, inj-A1: lifetime holds are rate limited per visitor and account
  assert.match(read('src/app/api/motiv/checkout/route.ts'), /lifetime-hold:ip:\$\{clientIp\(req\)\}[\s\S]*lifetime-hold:account:[\s\S]*holdPlace\('motiv'/);
  assert.match(kits, /lifetime-hold:account:\$\{account\.id\}[\s\S]*holdPlace\('kits'/);
  assert.match(read('src/app/motiv/page.tsx'), /notice === 'held'/);
  assert.match(read('src/app/kits/page.tsx'), /lifetime_held:/);
  assert.ok(!existsSync(new URL('../netlify/functions/lifetime-holds.mts', import.meta.url)), 'no scheduled job: no credits used while idle');
  const mig = read('netlify/database/migrations/046_launch_review.sql');
  assert.match(mig, /create table if not exists lifetime_holds/);
  assert.match(mig, /offer in \('motiv', 'kits', 'brain_beta'\)/);
}

console.log('lifetime holds tests passed');
