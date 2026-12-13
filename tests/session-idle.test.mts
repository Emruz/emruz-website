// Session timers and idle sign-out (#177): no polling of /api/me, the banner on a timer at session
// or step-up end, idle sign-out shared across tabs, and the idle period as an admin setting.
// Run: node --conditions=react-server --experimental-strip-types tests/session-idle.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ACTIVITY_KEY, ACTIVITY_WRITE_MS, FOCUS_CHECK_MS, MAX_DELAY, delayUntil, dueAt, focusCheckDue, guarded, idleDeadline, idleMs,
  lapsed, sharedActivity, shareActivity, stepUpPath, TOUCH_BEFORE_MS, TOUCH_GAP_MS, touchDue, type Me,
  accountEmail, DRAFT_TTL_MS, draftFate, ownerTag,
} from '../src/lib/session-timers.ts';
import { ADMIN_IDLE_MINUTES, ADMIN_SESSION_HOURS, IDLE_DAYS, STEP_UP_MINUTES, sessionEnd, stepUpEnd } from '../src/lib/server/session-core.ts';
import { checkSetting, resolveSettings, settingDef } from '../src/lib/server/settings-core.ts';

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.parse('2026-12-11T12:00:00Z');
const iso = (t: number) => new Date(t).toISOString();

// ---------- Pages ----------
for (const p of ['/admin', '/admin/settings', '/workbench', '/workbench/staff', '/partner', '/partner/team']) assert.ok(guarded(p), `${p} is guarded`);
for (const p of ['/', '/kits', '/account', '/motiv/account', '/signin']) assert.ok(!guarded(p), `${p} is not guarded`);
assert.ok(stepUpPath('/admin/accounts') && stepUpPath('/workbench/staff'));
assert.ok(!stepUpPath('/workbench') && !stepUpPath('/partner'), 'workbench and partner pages need a session, not step-up');

// ---------- Server: when the session and step-up end ----------
{
  const s = { expiresAt: T0 + 30 * 24 * HOUR, createdAt: T0 - HOUR, lastSeenAt: T0 };
  assert.equal(sessionEnd(s, false), T0 + IDLE_DAYS * 24 * HOUR, 'ordinary session: the sliding idle limit comes first');
  assert.equal(sessionEnd({ ...s, expiresAt: T0 + HOUR }, false), T0 + HOUR, 'the stored expiry when sooner');
  assert.equal(sessionEnd(s, true), T0 + ADMIN_IDLE_MINUTES * MIN, 'admin: the 2-hour idle limit');
  assert.equal(sessionEnd({ ...s, createdAt: T0 - 11 * HOUR }, true), T0 - 11 * HOUR + ADMIN_SESSION_HOURS * HOUR, 'admin: the 12-hour lifetime when sooner');
  assert.equal(stepUpEnd(T0), T0 + STEP_UP_MINUTES * MIN);
}

// ---------- Banner timer ----------
const admin: Me = { account: { email: 'a@emruz.com' }, isAdmin: true, stepUp: false, expiresAt: iso(T0 + 2 * HOUR), stepUpAt: iso(T0 + 40 * MIN), idleMinutes: 30 };
assert.equal(dueAt(admin, '/admin/settings'), T0 + 40 * MIN, 'step-up lapsing on an admin page');
assert.equal(dueAt(admin, '/workbench'), T0 + 2 * HOUR, 'step-up does not apply on the workbench');
assert.equal(dueAt({ ...admin, isAdmin: false }, '/admin/settings'), T0 + 2 * HOUR, 'step-up only for admins');
assert.equal(dueAt({ account: null }, '/admin'), null, 'signed out: nothing to wait for');
assert.equal(dueAt(null, '/admin'), null, 'no answer: nothing to wait for');
assert.equal(dueAt({ account: {}, expiresAt: 'nope' }, '/partner'), null, 'a bad time is ignored');
assert.equal(lapsed(admin, '/admin', T0), false);
assert.equal(lapsed(admin, '/admin', T0 + 40 * MIN), true, 'lapsed at step-up end');
assert.equal(lapsed(admin, '/partner', T0 + 40 * MIN), false);
assert.equal(lapsed(admin, '/partner', T0 + 2 * HOUR), true, 'lapsed at session end');
assert.equal(lapsed({ ...admin, stepUp: true }, '/admin', T0), true, 'already past step-up');
assert.equal(lapsed({ account: null }, '/workbench'), true, 'signed out');
assert.equal(lapsed(null, '/workbench'), false, 'a failed request shows nothing');
assert.equal(delayUntil(T0 + 5_000, T0), 5_000);
assert.equal(delayUntil(T0 - 5_000, T0), 0, 'past: fire now');
assert.equal(delayUntil(T0 + 30 * 24 * HOUR, T0), MAX_DELAY, 'a 30-day session is capped and re-armed');

// ---------- Idle sign-out, shared across tabs ----------
class Mem {
  m = new Map<string, string>();
  writes = 0;
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.writes++;
    this.m.set(k, v);
  }
}
assert.equal(idleMs(admin), 30 * MIN);
assert.equal(idleMs({ account: null, idleMinutes: 30 }), null, 'no idle sign-out when signed out');
assert.equal(idleMs({ account: {} }), null, 'no period: no idle sign-out');
{
  const shared = new Mem();
  assert.equal(sharedActivity(shared), 0);
  assert.ok(shareActivity(shared, T0));
  assert.equal(shared.getItem(ACTIVITY_KEY), String(T0));
  assert.ok(!shareActivity(shared, T0 + ACTIVITY_WRITE_MS - 1), 'writes are throttled');
  assert.ok(shareActivity(shared, T0 + ACTIVITY_WRITE_MS));
  assert.equal(shared.writes, 2);
  // Tab A idle since T0, tab B busy until T0 + 20 min: A stays signed in until 30 min after B's input
  const a = T0;
  shareActivity(shared, T0 + 20 * MIN);
  assert.equal(idleDeadline(a, shared, 30 * MIN), T0 + 50 * MIN, 'a busy tab keeps the others alive');
  assert.equal(idleDeadline(T0 + 45 * MIN, shared, 30 * MIN), T0 + 75 * MIN, "this tab's own later input counts");
  assert.equal(idleDeadline(T0, null, 30 * MIN), T0 + 30 * MIN, 'no storage: this tab alone');
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal(sharedActivity(broken), 0);
  assert.equal(shareActivity(broken, T0), false, 'storage errors are ignored');
}
assert.equal(focusCheckDue(T0, T0 + FOCUS_CHECK_MS - 1), false, 'focus checks at most once a minute');
assert.equal(focusCheckDue(T0, T0 + FOCUS_CHECK_MS), true);

// ---------- Keeping an active admin's server session alive ----------
{
  const m: Me = { account: {}, isAdmin: true, expiresAt: iso(T0 + 2 * HOUR) };
  assert.equal(touchDue(m, 0, false, T0), false, 'nothing while the end is far off');
  assert.equal(touchDue(m, 0, false, T0 + 2 * HOUR - TOUCH_BEFORE_MS - 1), false);
  assert.equal(touchDue(m, 0, false, T0 + 2 * HOUR - TOUCH_BEFORE_MS), true, 'input close to the end refreshes');
  assert.equal(touchDue(m, T0 + 2 * HOUR - 12 * MIN, false, T0 + 2 * HOUR - 12 * MIN + TOUCH_GAP_MS - 1), false, 'at most once a minute');
  assert.equal(touchDue(m, T0 + 2 * HOUR - 12 * MIN - TOUCH_GAP_MS, false, T0 + 2 * HOUR - 12 * MIN), true);
  assert.equal(touchDue(m, 0, true, T0 + 2 * HOUR - 5 * MIN), false, 'an end that did not move stops further tries');
  assert.equal(touchDue(m, 0, false, T0 + 2 * HOUR), false, 'too late: the session has ended');
  assert.equal(touchDue({ account: null, expiresAt: iso(T0) }, 0, false, T0 - MIN), false, 'signed out');
  assert.equal(touchDue({ account: {} }, 0, false, T0), false, 'end unknown');
  // A working admin: one refresh per window instead of one request a minute
  let end = T0 + 2 * HOUR;
  let last = 0;
  let calls = 0;
  for (let t = T0; t < T0 + 8 * HOUR; t += 10_000) {
    if (touchDue({ ...m, expiresAt: iso(end) }, last, false, t)) {
      calls++;
      last = t;
      end = t + ADMIN_IDLE_MINUTES * MIN;
    }
    assert.ok(t < end, 'the session never lapses while someone works');
  }
  assert.ok(calls <= 5, `8 hours of input: ${calls} refreshes (the old poll made 480)`);
  const touch = src('src/app/api/session/touch/route.ts');
  assert.match(touch, /export async function POST/);
  assert.match(touch, /sameOrigin\(req\)/, 'same-origin only');
  assert.match(touch, /currentAccount\(\)/, 'reading the session slides it');
  assert.doesNotMatch(touch, /export async function GET/);
  const guard = src('src/components/SessionGuard.tsx');
  assert.match(guard, /if \(!signingOut && touchDue\(answer, lastTouch, stuck, own\)\) void touch\(\)/, 'refresh only from input');
  assert.equal((guard.match(/\/api\/session\/touch/g) ?? []).length, 2, 'one call site (and the comment)');
}

// ---------- Setting ----------
{
  const def = settingDef('idle_sign_out_minutes')!;
  assert.equal(def.group, 'Sign-in');
  assert.equal(def.env, undefined, 'a database setting, not a Netlify variable');
  assert.equal(resolveSettings({}).idleSignOutMinutes, 30, 'default 30 minutes');
  assert.equal(resolveSettings({ idle_sign_out_minutes: '15' }).idleSignOutMinutes, 15);
  assert.equal(resolveSettings({ idle_sign_out_minutes: '1' }).idleSignOutMinutes, 30, 'out of range falls back');
  assert.deepEqual(checkSetting(def, '480'), { ok: true, value: '480' });
  assert.equal(checkSetting(def, '4').ok, false);
  assert.equal(checkSetting(def, '481').ok, false);
  assert.match(src('src/app/admin/settings/page.tsx'), /'Sign-in'\] as const/, 'shown on /admin/settings');
}

// ---------- Sources ----------
{
  const guard = src('src/components/SessionGuard.tsx');
  assert.doesNotMatch(guard, /setInterval/, 'no polling');
  assert.match(guard, /focusCheckDue\(lastCheck\)/, 'focus checks are throttled');
  assert.match(guard, /fetch\('\/auth\/signout', \{ method: 'POST'/, 'idle sign-out ends the server session');
  assert.match(guard, /location\.href = signInUrl\(\)/);
  assert.match(guard, /save\(form\)/, 'drafts are kept before signing out');
  assert.equal((guard.match(/\bme\(\)/g) ?? []).length, 4, '/api/me: one fetch helper, called from submit, the load and focus check and the draft restore');
  assert.equal((guard.match(/fetch\('\/api\/me'/g) ?? []).length, 1, 'one place fetches /api/me');
  assert.match(guard, /if \(inFlight && Date\.now\(\) - lastCheck < 1_000\) return inFlight/, 'page load shares one /api/me request');
  const me = src('src/app/api/me/route.ts');
  for (const f of ['account', 'isAdmin', 'isStaff', 'isPartner', 'isClient', 'isChatMember', 'impersonatedBy', 'stepUp', 'expiresAt', 'stepUpAt', 'idleMinutes']) {
    assert.match(me, new RegExp(`\\b${f}\\b`), `/api/me keeps ${f}`);
  }
  assert.match(src('src/app/layout.tsx'), /<SessionGuard \/>/);
}

console.log('session-idle: ok');

// ---------- Drafts belong to the account that typed them (Ship B security review) ----------
{
  assert.equal(accountEmail({ account: { email: 'Ana@Example.com' } }), 'ana@example.com');
  assert.equal(accountEmail({ account: null }), null);
  assert.equal(accountEmail(null), null);
  const ana = await ownerTag('ana@example.com');
  const bo = await ownerTag('bo@example.com');
  assert.equal(ana, await ownerTag('ANA@example.com'), 'tag ignores case');
  assert.notEqual(ana, bo);
  assert.match(ana, /^[0-9a-f]{32}$/);
  assert.ok(!ana.includes('ana'), 'tag does not hold the email');
  const d = (who: string | null, at = T0) => ({ at, who, values: { name: 'x' } });
  assert.equal(draftFate(d(ana), ana, T0 + HOUR), 'restore', 'own draft comes back');
  assert.equal(draftFate(d(bo), ana, T0 + HOUR), 'drop', "another account's draft is dropped");
  assert.equal(draftFate(d(null), ana, T0 + HOUR), 'drop', 'untagged draft is dropped');
  assert.equal(draftFate({ at: T0, values: { name: 'x' } }, ana, T0 + HOUR), 'drop', 'old format draft is dropped');
  assert.equal(draftFate(d(ana), ana, T0 + DRAFT_TTL_MS), 'drop', 'expired draft is dropped');
  assert.equal(draftFate(d(ana), null, T0 + HOUR), 'keep', 'kept while nobody is signed in');
  assert.equal(draftFate(null, ana, T0), 'keep');
  const guard = src('src/components/SessionGuard.tsx');
  assert.match(guard, /who: owner/, 'drafts are saved with their owner');
  assert.match(guard, /draftFate\(d, owner\)/, 'restore checks the owner');
  assert.doesNotMatch(guard, /JSON\.stringify\(\{[^}]*email/, 'drafts never store the email');
  // A session that ended while the page was open keeps its owner, so drafts typed then come back (review rev-1)
  const ask = guard.slice(guard.indexOf('async function ask()'), guard.indexOf('function me()'));
  assert.match(ask, /if \(email\) \{\s*try \{\s*owner = await ownerTag\(email\);/, 'owner is only set from a signed-in answer');
  assert.doesNotMatch(ask, /owner = null/, 'a signed-out answer never clears the owner');
}
