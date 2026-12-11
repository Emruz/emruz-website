// Email changes approved from the current default address (#157): each step, expiry, reuse, cancel,
// the support path for a lost mailbox, and the account and admin wiring. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const g = 'globalThis.__ec';
const SQL = `(strings, ...values) => { ${g}.queries.push({ q: strings.join('?'), values }); const r = ${g}.rows.shift() ?? []; return Promise.resolve(r); }`;
const FAKES: Record<string, string> = {
  'server-only': 'export {};',
  './db': `export const db = () => { const f = ${SQL}; f.begin = async (fn) => fn(${SQL}); return f; };
    export const logEvent = async (kind, detail, ids) => { ${g}.events.push({ kind, detail, ids }); };`,
  './config': `export const SITE_URL = 'https://emruz.test';`,
  './email': `export const sendEmail = async (to, subject, body, opts) => { if (${g}.failSend) throw new Error('down'); ${g}.emails.push({ to, subject, body, opts }); return 'send'; };`,
  './alerts': `export const securityEvent = async (kind, detail) => { ${g}.security.push({ kind, detail }); };`,
  './accounts': `export const addEmail = async (id, email, makeDefault) => { ${g}.added.push({ id, email, makeDefault }); return ${g}.addResult ?? 'done'; };`,
  './lease': `import { createHash, randomBytes } from 'node:crypto';
    export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
    export const randomToken = (n = 32) => randomBytes(n).toString('base64url');`,
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec in FAKES && (spec === 'server-only' || ctx.parentURL?.includes('/src/lib/server/email-changes'))) return fake(FAKES[spec]);
    return next(spec, ctx);
  },
});

type Q = { q: string; values: unknown[] };
type St = {
  queries: Q[]; rows: unknown[][]; events: { kind: string; detail: Record<string, unknown> }[];
  emails: { to: string; subject: string; body: string; opts?: { kind?: string } }[];
  security: { kind: string; detail: Record<string, unknown> }[]; added: { id: string; email: string; makeDefault: boolean }[];
  failSend?: boolean; addResult?: string;
};
const st = {} as St;
(globalThis as unknown as { __ec: St }).__ec = st;
const reset = (...rows: unknown[][]) => Object.assign(st, { queries: [], rows, events: [], emails: [], security: [], added: [], failSend: false, addResult: undefined });
const counted = (count: number) => Object.assign([], { count });
const flat = (s: string) => s.replace(/\s+/g, ' ');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { createHash } = await import('node:crypto');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const tokenOf = (body: string, op: string) => new RegExp(`op=${op}&token=([\\w-]+)`).exec(body)?.[1] ?? '';

const ec = await import('../src/lib/server/email-changes.ts');
const ACC = '11111111-1111-4111-8111-111111111111';
const change = (o: Record<string, unknown> = {}) => ({
  id: 'c1', account_id: ACC, action: 'add', email: 'new@x.com', identity_id: null, from_email: 'old@x.com', requested_by: 'self', note: null, ...o,
});

// Starting: the approval goes to the current default, never the new address; links are stored as hashes
{
  reset();
  assert.equal(await ec.startEmailChange({ id: ACC, email: 'Old@X.com' }, 'add', 'New@X.com'), 'sent');
  const [cancelQ, insertQ] = st.queries;
  assert.match(flat(cancelQ.q), /update email_changes set cancelled_at = now\(\), cancel_reason = \? where account_id = \? and confirmed_at is null and cancelled_at is null/, 'a new change replaces the pending one');
  assert.equal(cancelQ.values[0], 'replaced');
  assert.match(flat(insertQ.q), /make_interval\(mins => \?\)/);
  assert.ok(insertQ.values.includes(ec.LINK_MINUTES) && ec.LINK_MINUTES === 15, '15 minute links');
  assert.ok(insertQ.values.includes('new@x.com') && insertQ.values.includes('old@x.com'), 'bound to the address and the current default');
  assert.equal(st.emails.length, 1);
  const [mail] = st.emails;
  assert.equal(mail.to, 'Old@X.com', 'approval goes to the current default');
  assert.equal(mail.opts?.kind, 'account');
  const approve = tokenOf(mail.body, 'approve');
  const cancel = tokenOf(mail.body, 'cancel');
  assert.ok(approve.length >= 40 && cancel.length >= 40 && approve !== cancel);
  assert.ok(insertQ.values.includes(sha(approve)) && insertQ.values.includes(sha(cancel)), 'hashes stored');
  assert.ok(!insertQ.values.includes(approve) && !insertQ.values.includes(cancel), 'raw tokens never stored');
  assert.match(mail.body, /Not you\?/);
  assert.equal(st.events[0].kind, 'email_change_requested');
}
{
  reset();
  st.failSend = true;
  const log = console.error;
  console.error = () => {};
  assert.equal(await ec.startEmailChange({ id: ACC, email: 'old@x.com' }, 'remove', 'b@x.com', 'id1'), 'failed');
  console.error = log;
  assert.match(flat(st.queries.at(-1)!.q), /update email_changes set cancelled_at = now\(\)/, 'an unsent change is cancelled');
}

// Approving: single use, not expired, not cancelled
{
  reset([]);
  assert.equal(await ec.approveEmailChange('tok'), 'invalid', 'unknown, used, cancelled or expired link');
  const q = flat(st.queries[0].q);
  assert.match(q, /set approved_at = now\(\), approve_hash = null/, 'used once');
  assert.match(q, /approved_at is null and cancelled_at is null and approve_expires_at > now\(\)/, 'expiry and cancel checked');
  assert.equal(st.queries[0].values.at(-1) ?? st.queries[0].values[0], sha('tok'));
}
// The default changed since the request: void
{
  reset([change()], [{ email: 'other@x.com' }]);
  assert.equal(await ec.approveEmailChange('tok'), 'stale');
  assert.match(flat(st.queries.at(-1)!.q), /cancel_reason = \?/);
  assert.equal(st.queries.at(-1)!.values[0], 'stale');
  assert.equal(st.emails.length, 0);
}
// Remove applies on approval
{
  reset([change({ action: 'remove', email: 'b@x.com', identity_id: 'id1' })], [{ email: 'Old@x.com' }], counted(1), []);
  assert.equal(await ec.approveEmailChange('tok'), 'removed');
  assert.match(flat(st.queries[2].q), /delete from identities where id = \? and account_id = \? and provider = 'email' and lower\(coalesce\(email, ''\)\) <> \?/, 'never the default');
  assert.match(flat(st.queries[3].q), /set confirmed_at = now\(\)/);
  assert.equal(st.events[0].kind, 'email_removed');
}
{
  reset([change({ action: 'remove', identity_id: 'id1' })], [{ email: 'old@x.com' }], counted(0));
  assert.equal(await ec.approveEmailChange('tok'), 'stale', 'identity gone or last sign-in method');
}
// Add: approval sends the confirmation to the new address
{
  reset([change()], [{ email: 'old@x.com' }], [], []);
  assert.equal(await ec.approveEmailChange('tok'), 'confirm_sent');
  assert.equal(st.emails.length, 1);
  assert.equal(st.emails[0].to, 'new@x.com');
  const confirm = tokenOf(st.emails[0].body, 'confirm');
  assert.ok(confirm.length >= 40);
  const upd = st.queries.at(-1)!;
  assert.match(flat(upd.q), /set confirm_hash = \?, confirm_expires_at = now\(\) \+ make_interval\(mins => \?\)/);
  assert.equal(upd.values[0], sha(confirm));
  assert.equal(st.added.length, 0, 'nothing changes on approval alone');
}
{
  reset([change()], [{ email: 'old@x.com' }], [{ '?column?': 1 }]);
  assert.equal(await ec.approveEmailChange('tok'), 'taken');
  assert.equal(st.emails.length, 0);
}

// Confirming: an owner's change needs that account signed in; the link is used once
{
  reset([]);
  assert.equal(await ec.confirmEmailChange('tok', ACC), 'invalid');
  assert.match(flat(st.queries[0].q), /approved_at is not null and confirmed_at is null and cancelled_at is null and confirm_expires_at > now\(\)/, 'needs approval first');
}
{
  reset([change()]);
  assert.equal(await ec.confirmEmailChange('tok', null), 'signin');
  assert.equal(st.queries.length, 1, 'link not used up when signed out');
  reset([change()]);
  assert.equal(await ec.confirmEmailChange('tok', '22222222-2222-4222-8222-222222222222'), 'signin', 'another account');
}
{
  reset([change()], [change()], [{ email: 'old@x.com' }]);
  assert.equal(await ec.confirmEmailChange('tok', ACC), 'added');
  assert.match(flat(st.queries[1].q), /set confirmed_at = now\(\), confirm_hash = null where id = \? and confirm_hash = \? and confirmed_at is null/, 'used once');
  assert.deepEqual(st.added, [{ id: ACC, email: 'new@x.com', makeDefault: false }]);
  assert.equal(st.emails.length, 0);
}
{
  reset([change({ action: 'default' })], [change({ action: 'default' })], [{ email: 'old@x.com' }]);
  assert.equal(await ec.confirmEmailChange('tok', ACC), 'default');
  assert.equal(st.added[0].makeDefault, true);
  assert.equal(st.emails[0].to, 'old@x.com', 'old address told');
}
{
  reset([change()], [], []);
  assert.equal(await ec.confirmEmailChange('tok', ACC), 'invalid', 'lost the race to a second click');
  assert.equal(st.added.length, 0);
}
{
  reset([change()], [change()], [{ email: 'changed@x.com' }], []);
  assert.equal(await ec.confirmEmailChange('tok', ACC), 'stale');
  assert.equal(st.added.length, 0);
}
{
  reset([change()], [change()], [{ email: 'old@x.com' }], []);
  st.addResult = 'taken';
  assert.equal(await ec.confirmEmailChange('tok', ACC), 'taken');
  assert.match(flat(st.queries.at(-1)!.q), /confirmed_at = null, cancelled_at = now\(\), cancel_reason = 'taken'/);
}
// A support change for a lost mailbox confirms without a session
{
  const c = change({ action: 'default', requested_by: 'admin:boss@emruz.com' });
  reset([c], [c], [{ email: 'old@x.com' }]);
  assert.equal(await ec.confirmEmailChange('tok', null), 'default');
  // Ship A review, sens-A2: the lost mailbox stops signing in and every session ends
  const qs = st.queries.map((q) => flat(q.q));
  assert.ok(qs.some((q) => /delete from identities where account_id = \? and provider = 'email' and lower\(email\) = \?/.test(q)), 'old email sign-in removed');
  assert.ok(qs.some((q) => /delete from sessions where account_id = \?/.test(q)), 'sessions end');
}
{
  // A change the owner made keeps the old address's sign-in (it is still theirs)
  reset([change({ action: 'default' })], [change({ action: 'default' })], [{ email: 'old@x.com' }]);
  assert.equal(await ec.confirmEmailChange('tok', ACC), 'default');
  assert.ok(!st.queries.some((q) => /delete from (identities|sessions)/.test(q.q)));
}

// "Not you?": cancels, logs and alerts
{
  reset([change({ confirmed_at: null })]);
  assert.equal(await ec.refuseEmailChange('tok', '1.2.3.4'), 'cancelled');
  const q = flat(st.queries[0].q);
  assert.match(q, /set refused_at = now\(\), cancel_hash = null/, 'used once');
  assert.match(q, /refused_at is null and created_at > now\(\) - make_interval\(hours => \?\)/);
  // Ship A review, edge-B2: every pending change on the account stops, not only this one
  assert.match(flat(st.queries[1].q), /update email_changes set cancelled_at = now\(\), cancel_reason = \? where account_id = \? and confirmed_at is null and cancelled_at is null/);
  assert.deepEqual(st.queries[1].values, ['refused', ACC]);
  assert.match(flat(st.queries[2].q), /delete from sessions where account_id = \?/, 'signs the account out everywhere');
  assert.equal(st.queries[2].values[0], ACC);
  assert.equal(st.security[0].kind, 'email_change_refused');
  assert.equal(st.security[0].detail.applied, false);
  assert.equal(st.events[0].kind, 'email_change_refused');
}
{
  reset([change({ confirmed_at: new Date() })]);
  assert.equal(await ec.refuseEmailChange('tok'), 'already_done', 'still logged after the change went through');
  assert.equal(st.security[0].detail.applied, true);
  reset([]);
  assert.equal(await ec.refuseEmailChange('tok'), 'invalid');
  assert.equal(st.security.length, 0);
}

// Support
{
  reset([{ email: 'Old@x.com' }], [], [], [change({ action: 'default', requested_by: 'admin:boss@emruz.com', note: 'called back on the number on file' })], [], []);
  assert.equal(await ec.adminStartEmailChange('boss@emruz.com', ACC, 'New@x.com', 'called back on the number on file'), 'confirm_sent');
  const ins = st.queries.find((q) => /insert into email_changes/.test(q.q))!;
  assert.match(flat(ins.q), /approved_at\) values .*now\(\)\)/, 'support checked identity, so no approval link');
  assert.ok(ins.values.includes('admin:boss@emruz.com'));
  assert.deepEqual(st.emails.map((m) => m.to), ['new@x.com', 'Old@x.com'], 'confirmation to the new address, notice to the old');
  assert.equal(st.events[0].kind, 'email_change_by_support');
  assert.ok(!('note' in st.events[0].detail), 'the identity check note stays with the change, not in the events log');
}
{
  reset([{ email: 'old@x.com' }], [{ '?column?': 1 }]);
  assert.equal(await ec.adminStartEmailChange('boss@emruz.com', ACC, 'taken@x.com', 'checked by phone'), 'taken');
  reset([]);
  assert.equal(await ec.adminStartEmailChange('boss@emruz.com', ACC, 'a@x.com', 'checked by phone'), 'none');
  reset(counted(1));
  assert.equal(await ec.adminCancelEmailChange('boss@emruz.com', ACC, 'c1'), true);
  assert.match(flat(st.queries[0].q), /approve_hash = null, confirm_hash = null where id = \? and account_id = \?/, 'its links stop working');
  assert.equal(st.events[0].kind, 'email_change_cancelled_by_support');
}

// Status
{
  const future = new Date(Date.now() + 60_000);
  const past = new Date(Date.now() - 60_000);
  const base = { approved_at: null, confirmed_at: null, cancelled_at: null, approve_expires_at: future, confirm_expires_at: null };
  assert.equal(ec.changeStatus(base), 'awaiting_approval');
  assert.equal(ec.changeStatus({ ...base, approve_expires_at: past }), 'expired');
  assert.equal(ec.changeStatus({ ...base, approved_at: past, confirm_expires_at: future }), 'awaiting_confirmation');
  assert.equal(ec.changeStatus({ ...base, approved_at: past, confirm_expires_at: past }), 'expired');
  assert.equal(ec.changeStatus({ ...base, cancelled_at: past }), 'cancelled');
  assert.equal(ec.changeStatus({ ...base, approved_at: past, confirmed_at: past }), 'done');
}

// Wiring
{
  const actions = read('src/app/account/actions.ts');
  for (const fn of ['addEmailAddress', 'makeDefaultEmail', 'removeEmailAddress']) {
    const body = actions.slice(actions.indexOf(`export async function ${fn}`)).split('\nexport ')[0];
    assert.match(body, /requireRecentSignIn\(a, /, `${fn} needs a recent sign-in`);
    assert.match(body, /await startChange\(a, /, `${fn} goes through approval`);
  }
  assert.ok(!/sendEmail|update accounts set email|delete from identities/.test(actions), 'the account page changes no email directly');
  assert.match(actions, /rateLimit\(`email-change:\$\{a\.id\}`, 5, 3600\)/, 'rate limit kept');

  const verify = read('src/app/auth/verify/confirm/route.ts');
  assert.match(verify, /t\.purpose === 'change_email' \|\| t\.purpose === 'add_email'\) return to\('\/account\?email=expired/, 'old change links refused');
  assert.ok(!verify.includes('addEmail('));

  const route = read('src/app/auth/email-change/confirm/route.ts');
  assert.match(route, /export async function POST/);
  assert.ok(!/export async function GET/.test(route), 'opening the link changes nothing');
  assert.match(route, /if \(!sameOrigin\(req\)\)/);
  assert.match(read('src/app/auth/email-change/page.tsx'), /method="post"/);

  const admin = read('src/app/admin/users/actions.ts');
  const sup = admin.slice(admin.indexOf('async function supportAdmin'));
  assert.match(sup, /if \(!isAdmin\(admin\)\) notFound\(\);/);
  assert.match(sup, /requireRecentSignIn\(admin!/);
  assert.match(admin, /if \(note\.length < 10\) back\('note'\)/, 'identity check note required');
  assert.match(read('src/app/admin/users/[id]/page.tsx'), /if \(!isAdmin\(me\) \|\| !isUuid\(id\)\) notFound\(\);/);

  const mig = read('netlify/database/migrations/047_email_changes.sql');
  assert.match(mig, /create table if not exists email_changes/);
  assert.ok(!/\b(drop|alter table (?!email_changes))/i.test(mig), 'additive only, so a rollback works');
  assert.match(read('src/lib/privacy/data.ts'), /delete from email_changes where/, 'erased with the account data');
  assert.match(read('src/lib/server/alerts.ts'), /email_change_refused: \{ threshold: 3,/);
}

console.log('email-change-approval: ok');
