// Privacy request form (#150): bot check, once-a-week low-priority confirmation, no request left
// without an email. Runs the form action and fileRequest against fakes, no database. Run: npm test
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

type Call = { to: string; subject: string; opts: Record<string, unknown> };
const state = {
  queries: [] as { sql: string; values: unknown[] }[],
  emails: [] as Call[],
  decision: 'send' as 'send' | 'held' | 'duplicate',
  human: true,
  allow: true,
};
(globalThis as Record<string, unknown>).__pr = state;

const g = 'globalThis.__pr';
const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const FAKES: Record<string, string> = {
  'server-only': 'export {};',
  'next/headers': `export const headers = async () => new Headers({ 'x-nf-client-connection-ip': '203.0.113.7' }); export const cookies = async () => ({ get: () => undefined, set: () => {} });`,
  'next/navigation': `export const redirect = (url) => { const e = new Error('REDIRECT'); e.url = url; throw e; };`,
  '@/lib/server/api': `export const ipFromHeaders = (h) => h.get('x-nf-client-connection-ip') || 'unknown';`,
  '@/lib/server/bot-check': `export const passesBotCheck = async (form) => { ${g}.checked = form; return ${g}.human; };`,
  '@/lib/privacy/data': `export const eraseSubject = async () => ({}); export const exportSubject = async () => ({}); export const subjectForAccount = async () => ({}); export const subjectForEmail = async () => ({ accountId: null });`,
  './avatars': 'export const deleteAvatar = async () => {};',
  './config': `export const IS_PROD = false; export const SITE_URL = 'https://emruz.test'; export const adminEmails = () => [];`,
  './db': `export const db = () => (strings, ...values) => { ${g}.queries.push({ sql: strings.join('?'), values }); return Promise.resolve(/^\\s*insert/.test(strings[0]) ? [{ id: 'req-1' }] : []); };
    export const logEvent = async () => {};
    export const rateLimit = async () => ${g}.allow;`,
  './email': `export const sendEmail = async (to, subject, text, opts = {}) => { ${g}.emails.push({ to, subject, opts }); return ${g}.decision; };`,
  './lease': `export const randomToken = () => 'tok'; export const sha256 = (s) => 'h:' + s;`,
  './settings': `export const siteSettings = async () => ({ alertEmails: [] });`,
};
const ALIAS: Record<string, string> = {
  '@/lib/server/privacy': '../src/lib/server/privacy.ts',
  '@/lib/privacy/core': '../src/lib/privacy/core.ts',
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

const { submitPrivacyRequest } = await import('../src/app/privacy/request/actions.ts');
const { fileRequest } = await import('../src/lib/server/privacy.ts');
const { CONFIRM_RESEND_DAYS, LOW_PRIORITY } = await import('../src/lib/server/email-core.ts');

const reset = (o: Partial<typeof state> = {}) => {
  state.queries = [];
  state.emails = [];
  Object.assign(state, { decision: 'send', human: true, allow: true }, o);
};
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const valid = { kind: 'access', email: 'Ann@Example.com', name: 'Ann' };
async function submit(f: FormData): Promise<string> {
  try {
    await submitPrivacyRequest(f);
  } catch (e) {
    const url = (e as { url?: string }).url;
    if (url) return url;
    throw e;
  }
  throw new Error('no redirect');
}
const inserts = () => state.queries.filter((q) => /insert into privacy_requests/.test(q.sql));
const deletes = () => state.queries.filter((q) => /delete from privacy_requests/.test(q.sql));

// ---------- Bot check ----------
{
  reset({ human: false });
  assert.equal(await submit(form(valid)), '/privacy/request?sent=1', 'a failed check looks like success');
  assert.equal(state.emails.length, 0, 'and sends nothing');
  assert.equal(state.queries.length, 0, 'and stores nothing');

  reset();
  assert.match(await submit(form({ ...valid, email: 'not-an-address' })), /^\/privacy\/request\?error=/);
  assert.equal(state.emails.length, 0, 'invalid input sends nothing');
}

// ---------- A real request ----------
{
  reset();
  assert.equal(await submit(form(valid)), '/privacy/request?sent=1');
  assert.equal(inserts().length, 1, 'stored');
  assert.equal(state.emails.length, 1);
  const [mail] = state.emails;
  assert.equal(mail.to, 'ann@example.com');
  assert.deepEqual(mail.opts, { kind: 'privacy-confirm', oncePerDays: CONFIRM_RESEND_DAYS, scope: 'access' }, 'low priority, once a week per kind');
  assert.ok(LOW_PRIORITY.has('privacy-confirm'), 'held past the daily budget');
  assert.equal(deletes().length, 0, 'kept when sent');
}

// ---------- Not sent: repeat within the week, or held at the budget ----------
for (const decision of ['duplicate', 'held'] as const) {
  reset({ decision });
  assert.equal(await submit(form(valid)), '/privacy/request?sent=1', `${decision}: same answer as a sent request`);
  assert.equal(deletes().length, 1, `${decision}: the unconfirmed request is removed`);
  assert.deepEqual(deletes()[0].values, ['req-1']);
  assert.match(deletes()[0].sql, /status = 'unconfirmed'/, 'only an unconfirmed row');
}

// ---------- Rate limits still apply ----------
{
  reset({ allow: false });
  assert.equal(await submit(form(valid)), '/privacy/request?error=limit');
  assert.equal(state.emails.length + state.queries.length, 0);
}

// ---------- Account page: own address, always sent ----------
{
  reset();
  assert.equal(await fileRequest({ kind: 'delete', email: 'ann@example.com', name: null, details: null, california: false }, '203.0.113.7', 'acct-1'), 'sent');
  assert.deepEqual(state.emails[0].opts, { kind: 'account' });
  assert.ok(!LOW_PRIORITY.has('account'));
}

console.log('privacy-request-form: ok');
