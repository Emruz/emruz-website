// Launch job and the database (#179): with no launch due, the job answers from a flag in Netlify
// Blobs and makes no database query; when a launch is due it runs and sets the flag again.
// Run: node --conditions=react-server --experimental-strip-types tests/launch-tick-flag.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const FAKES: Record<string, string> = {
  '../db': `export const db = () => { throw new Error('database queried'); };`,
  './offer': `export const runLaunchTick = async () => { throw new Error('runLaunchTick called'); };`,
  '../public-names': `export const dropPublic = async () => {}; export const OFFERS = 'offers';`,
  './flag': `export const readLaunchFlag = async () => []; export const writeLaunchFlag = async () => {};`,
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec in FAKES && ctx.parentURL?.endsWith('/launch/tick.ts')) return fake(FAKES[spec]);
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const core = await import('../src/lib/server/launch/tick-core.ts');
const { scheduledLaunchTick } = await import('../src/lib/server/launch/tick.ts');
const { DAY, betaWindowEnd } = await import('../src/lib/server/launch/core.ts');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const NOON = Date.parse('2026-12-20T12:05:00Z');
const MIDNIGHT = Date.parse('2026-12-20T00:05:00Z');
const iso = (t: number) => new Date(t).toISOString();

// ---------- When the database is needed ----------
assert.equal(core.tickDue([], NOON), false, 'no launch: no query');
assert.equal(core.tickDue(null, NOON), true, 'flag unreadable: check the database');
assert.equal(core.tickDue([], MIDNIGHT), true, 'daily check after midnight UTC');
assert.equal(core.tickDue([], Date.parse('2026-12-20T00:15:00Z')), false, 'only the first run of the day');
assert.equal(core.tickDue([{ product: 'motiv-brain', from: iso(NOON + DAY) }], NOON), false, 'closing: nothing to do before the charge time');
assert.equal(core.tickDue([{ product: 'motiv-brain', from: iso(NOON - 1) }], NOON), true, 'charge time reached');

// ---------- Which launches stay active ----------
const row = (o: Partial<import('../src/lib/server/launch/tick-core.ts').LaunchState> = {}) => ({
  product: 'motiv-brain', charge_at: new Date(NOON - 2 * DAY), beta_cents: null, beta_window_days: 14, waiting: false, unlicensed: false, ...o,
});
assert.deepEqual(core.activeLaunches([row()], NOON), [], 'charged, settled, licensed, no beta: done');
assert.deepEqual(core.activeLaunches([row({ charge_at: new Date(NOON + DAY) })], NOON), [{ product: 'motiv-brain', from: iso(NOON + DAY) }], 'closing stays');
assert.equal(core.activeLaunches([row({ waiting: true })], NOON).length, 1, 'reservations to charge or invoices open');
assert.equal(core.activeLaunches([row({ unlicensed: true })], NOON).length, 1, 'paid with no licence');
assert.equal(core.activeLaunches([row({ beta_cents: 9900 })], NOON).length, 1, 'beta tester window open');
const afterBeta = betaWindowEnd(new Date(NOON - 2 * DAY), 14).getTime() + 1;
assert.deepEqual(core.activeLaunches([row({ beta_cents: 9900 })], afterBeta), [], 'beta window over');
assert.deepEqual(core.activeLaunches([row({ charge_at: null })], NOON), [], 'no charge time: nothing scheduled');

// ---------- Flag format ----------
assert.deepEqual(core.parseLaunches([{ product: 'a', from: iso(NOON) }]), [{ product: 'a', from: iso(NOON) }]);
assert.equal(core.parseLaunches({}), null);
assert.equal(core.parseLaunches([{ product: 'a', from: 'soon' }]), null, 'damaged flag reads as unreadable');
assert.deepEqual(core.withLaunch([{ product: 'b', from: 'x' }, { product: 'a', from: 'old' }], { product: 'a', from: 'new' }), [
  { product: 'a', from: 'new' }, { product: 'b', from: 'x' },
]);

// ---------- The scheduled job ----------
type Launch = { product: string; from: string };
function deps(flag: Launch[] | null, states: ReturnType<typeof row>[] = []) {
  const log = { ran: 0, queried: 0, written: [] as Launch[][], dropped: 0 };
  return {
    log,
    d: {
      read: async () => flag,
      write: async (l: Launch[]) => void log.written.push(l),
      run: async () => (log.ran++, { charged: 0 }),
      states: async () => (log.queried++, states),
      placesChanged: async () => void log.dropped++,
    },
  };
}
{
  // No launch: no database at all (the real db fake throws if touched)
  const { log, d } = deps([]);
  assert.deepEqual(await scheduledLaunchTick(NOON, d), { skipped: true, active: 0 });
  assert.deepEqual(log, { ran: 0, queried: 0, written: [], dropped: 0 });
  await scheduledLaunchTick(NOON);
}
{
  // Closing offer before its charge time: still no database
  const { log, d } = deps([{ product: 'motiv-brain', from: iso(NOON + DAY) }]);
  assert.equal((await scheduledLaunchTick(NOON, d)).skipped, true);
  assert.equal(log.ran + log.queried, 0);
}
{
  // Launch day: charges, holds and beta offers run, and the flag keeps the launch while work remains
  const { log, d } = deps([{ product: 'motiv-brain', from: iso(NOON - DAY) }], [row({ charge_at: new Date(NOON - DAY), waiting: true })]);
  const out = await scheduledLaunchTick(NOON, d);
  assert.equal(out.skipped, false);
  assert.equal(log.ran, 1);
  assert.equal(out.active, 1);
  assert.equal(log.written.length, 0, 'unchanged flag is not rewritten');
  assert.equal(log.dropped, 0, 'nothing charged: product pages unchanged');
  const charged = deps([{ product: 'motiv-brain', from: iso(NOON - DAY) }], []);
  await scheduledLaunchTick(NOON, { ...charged.d, run: async () => ({ charged: 2 }) });
  assert.equal(charged.log.dropped, 1, 'charges change the places shown: snapshot dropped');
}
{
  // Everything settled: the launch leaves the flag and later runs skip the database
  const { log, d } = deps([{ product: 'motiv-brain', from: iso(NOON - 2 * DAY) }], [row()]);
  await scheduledLaunchTick(NOON, d);
  assert.deepEqual(log.written, [[]]);
}
{
  // Daily check finds a launch the flag missed (a failed write) and adds it
  const { log, d } = deps([], [row({ charge_at: new Date(MIDNIGHT + 3 * DAY) })]);
  await scheduledLaunchTick(MIDNIGHT, d);
  assert.deepEqual(log.written, [[{ product: 'motiv-brain', from: iso(MIDNIGHT + 3 * DAY) }]]);
}
{
  // Unreadable flag: run, and a failed write doesn't fail the job
  const { log, d } = deps(null, []);
  const out = await scheduledLaunchTick(NOON, { ...d, write: async () => { throw new Error('blobs down'); } });
  assert.equal(log.ran, 1);
  assert.equal(out.active, 0);
}

// ---------- Wiring ----------
assert.match(read('src/app/api/launch/tick/route.ts'), /scheduledLaunchTick\(\)/, 'the scheduled route uses the flag');
assert.match(read('src/lib/server/launch/offer.ts'), /await markLaunch\(product, chargeAt\)/, 'closing an offer sets the flag');
const flag = read('src/lib/server/launch/flag.ts');
assert.match(flag, /getStore\(\{ name: 'launch', consistency: 'strong' \}\)/);
assert.doesNotMatch(flag, /from '\.\.\/db'/, 'the flag never touches Postgres');

console.log('launch-tick-flag: ok');
