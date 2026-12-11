// Chat lead form spam defence (#160): the host's bot check, one request per address a week,
// a limit per IP, and the confirmation held once the day's email budget is reached.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-lead-spam.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { LOW_PRIORITY, decide } from '../src/lib/server/email-core.ts';

const read = (p: string) => readFileSync(p, 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');

// ---------- A fake host: bot check, rate limits, chat_leads and mail ----------
interface Lead { site: string; email: string; at: number }
interface Mail { to: string; lowPriority: boolean }
const state = {
  human: true,
  leads: [] as Lead[],
  counts: new Map<string, number>(),
  mails: [] as Mail[],
};
(globalThis as Record<string, unknown>).__lead = state;

const fakeHost = `
  const s = () => globalThis.__lead;
  const DAY = 86400000;
  const sql = async (strings, ...v) => {
    const q = strings.join('?');
    if (q.includes('select 1 from chat_leads')) {
      const [site, email, days] = v;
      return s().leads.filter((l) => l.site === site && l.email === email && l.at > Date.now() - days * DAY).map(() => ({ '?column?': 1 }));
    }
    if (q.includes('insert into chat_leads')) { s().leads.push({ site: v[0], email: v[5], at: Date.now() }); return []; }
    return [];
  };
  sql.json = (x) => x;
  export const db = () => sql;
  export const siteKey = () => 'emruz';
  export const siteUrl = () => 'https://emruz.test';
  export const chatHost = () => ({ siteName: 'Emruz' });
  export const randomToken = () => 'token-0123456789abcdefghij';
  export const sha256 = (x) => 'h:' + x;
  export const rateLimit = async (key, limit) => { const c = s().counts; c.set(key, (c.get(key) ?? 0) + 1); return c.get(key) <= limit; };
  export const rateLimitCheck = async (key, limit) => ({ ok: await rateLimit(key, limit), retryAfter: 60 });
  export const sendEmail = async (to, subject, text, opts) => { s().mails.push({ to, lowPriority: !!opts?.lowPriority }); };
  export const passesBotCheck = async (f) => s().human && !f.get('website');
  export const chatSettings = async () => ({});
  export const clientIp = (req) => req.headers.get('x-nf-client-connection-ip') || 'unknown';
  export const sameOrigin = () => true;
  export const isProd = () => false;
`;
const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
registerHooks({
  resolve(spec, ctx, next) {
    const parent = ctx.parentURL ?? '';
    if (parent.includes('/src/modules/chat/')) {
      if (spec === 'server-only') return fake('');
      if (spec === 'next/server') return fake('export const after = (f) => {};');
      if (/(^|\/)host$/.test(spec)) return fake(fakeHost);
      if (/(^|\/)sites$/.test(spec)) return fake(`export const getSite = async () => null; export const requestContext = async () => ({ site: { key: 'emruz', name: 'Emruz' }, accountId: null, embedded: true });`);
      if (/\/(bot-answers|bots|routing|kb-store|log|pages)$/.test(spec)) {
        return fake(`export const askBot = 0, botFeatured = 0, botFor = async () => null, botView = 0, BOT_KEY = 'b', cleanPath = (p) => p,
          syncReleases = 0, chatSessionId = async () => null, logOffered = 0, logQuestion = 0, recordChatEvent = 0, refreshPageIndex = 0;`);
      }
      if (spec.startsWith('.') && !spec.endsWith('.ts')) return next(`${spec}.ts`, ctx);
    }
    if (spec === 'server-only') return fake('');
    return next(spec, ctx);
  },
});

const { chatLeadPost } = await import('../src/modules/chat/handlers/chat.ts');
const { LEAD_REPEAT_DAYS } = await import('../src/modules/chat/core.ts');

let ip = 0;
const post = (body: Record<string, unknown>, from = `203.0.113.${++ip}`) =>
  chatLeadPost(new Request('https://emruz.test/api/chat/lead', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-nf-client-connection-ip': from },
    body: JSON.stringify(body),
  }));
const lead = (email: string) => ({ kind: 'lead', name: 'Ada', email, topic: 'sales', note: '' });
const reset = () => { state.human = true; state.leads = []; state.counts.clear(); state.mails = []; };

// A person gets a low-priority confirmation
{
  reset();
  const r = await post(lead('ada@example.com'));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
  assert.deepEqual(state.mails, [{ to: 'ada@example.com', lowPriority: true }], 'confirmation sent as low priority');
  assert.equal(state.leads.length, 1);
}

// A bot gets the same answer and nothing is saved or sent
{
  reset();
  state.human = false;
  const r = await post(lead('victim@example.com'));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true }, 'bots learn nothing');
  assert.equal(state.leads.length, 0);
  assert.equal(state.mails.length, 0);
  state.human = true;
  const h = await post({ ...lead('victim@example.com'), website: 'spam.example' });
  assert.deepEqual(await h.json(), { ok: true }, 'honeypot answered like a success');
  assert.equal(state.mails.length, 0, 'honeypot sends nothing');
}

// A repeat from the same address within the week: same answer, nothing saved or sent
{
  reset();
  await post(lead('ada@example.com'));
  const again = await post({ ...lead('ada@example.com'), kind: 'lead' });
  assert.equal(again.status, 200);
  assert.deepEqual(await again.json(), { ok: true }, "the answer doesn't tell who asked before");
  assert.equal(state.leads.length, 1, 'not saved again');
  assert.equal(state.mails.length, 1, 'not mailed again');
  // Older than the window: a new request goes through
  state.leads[0].at -= (LEAD_REPEAT_DAYS * 86_400_000) + 60_000;
  await post(lead('ada@example.com'));
  assert.equal(state.mails.length, 2, 'a week later it is sent');
  // Another address is not affected
  await post(lead('grace@example.com'));
  assert.equal(state.mails.length, 3);
  assert.equal(LEAD_REPEAT_DAYS, 7);
}

// Five an hour per IP
{
  reset();
  const same = '198.51.100.7';
  for (let i = 0; i < 5; i++) assert.equal((await post(lead(`p${i}@example.com`), same)).status, 200);
  const r = await post(lead('p5@example.com'), same);
  assert.equal(r.status, 429, 'rate limited by IP');
  assert.equal(state.mails.length, 5);
  assert.equal((await post(lead('p6@example.com'), '198.51.100.8')).status, 200, 'another IP still works');
}

// ---------- Held once the day's budget is reached ----------
assert.ok(LOW_PRIORITY.has('chat-confirm'), 'the visitor confirmation is low priority');
assert.ok(!LOW_PRIORITY.has('chat'), 'lead notices to the team still go');
assert.equal(decide('chat-confirm', 100, 100, false), 'held');
assert.equal(decide('chat-confirm', 99, 100, false), 'send');
assert.equal(decide('chat', 100, 100, false), 'send');

// ---------- Host wiring ----------
{
  const host = flat(read('src/lib/server/chat-host.ts'));
  assert.match(host, /kind: opts\?\.lowPriority \? 'chat-confirm' : 'chat'/, 'lowPriority maps to the held kind');
  assert.match(host, /passesBotCheck: \(fields\) => passesBotCheck\(fields, 'chat-lead'\)/, 'failures logged against the chat lead form');
  const leads = flat(read('src/modules/chat/leads.ts'));
  assert.match(leads, /\{ lowPriority: true \}/, 'confirmation sent as low priority');
  assert.doesNotMatch(read('src/modules/chat/ui/BotCheck.tsx'), /info@emruz\.com/, 'no host address in the module, which other sites embed');
  assert.match(read('src/modules/chat/ui/BotCheck.tsx'), /fetch\('\/api\/bot-check'/);
}

console.log('chat-lead-spam: ok');
