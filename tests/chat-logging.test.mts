// Chat bot logging (#94): events from the widget, consent linking, export and erasure, retention, policy.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-logging.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const { parseChatEvent, CHAT_SESSION_COOKIE, CHAT_SESSION_DAYS, EVENT_WINDOW_HOURS } = await import('../src/modules/chat/core.ts');
const data = await import('../src/lib/privacy/data.ts');
const privacyCore = await import('../src/lib/privacy/core.ts');

const LOG = '0b1c2d3e-4f50-4a61-8b72-9c8d7e6f5a4b';

// ---------- Events from the widget ----------
assert.deepEqual(parseChatEvent({ log: LOG, kind: 'rate', rating: 1 }), { log: LOG, kind: 'rate', rating: 1 });
assert.deepEqual(parseChatEvent({ log: LOG.toUpperCase(), kind: 'rate', rating: -1 }), { log: LOG, kind: 'rate', rating: -1 }, 'log ID lowercased');
assert.deepEqual(parseChatEvent({ log: LOG, kind: 'click', target: '/motiv#plans' }), { log: LOG, kind: 'click', target: '/motiv#plans' });
assert.deepEqual(parseChatEvent({ log: LOG, kind: 'action_accepted', target: 'motiv-pricing' }), { log: LOG, kind: 'action_accepted', target: 'motiv-pricing' });
for (const bad of [
  null, 'x', {}, { log: 'nope', kind: 'rate', rating: 1 }, { log: LOG, kind: 'rate', rating: 0 }, { log: LOG, kind: 'rate', rating: '1' },
  { log: LOG, kind: 'click', target: 'https://evil.example/' }, { log: LOG, kind: 'click', target: '//evil.example' },
  { log: LOG, kind: 'click', target: `/${'a'.repeat(250)}` }, { log: LOG, kind: 'click' },
  { log: LOG, kind: 'action_accepted', target: 'Bad Action' }, { log: LOG, kind: 'action_offered', target: 'x' }, { log: LOG, kind: 'other' },
]) {
  assert.equal(parseChatEvent(bad), null, JSON.stringify(bad));
}
assert.equal(CHAT_SESSION_COOKIE, 'emruz_chat');
assert.ok(CHAT_SESSION_DAYS <= 30);
assert.equal(EVENT_WINDOW_HOURS, 24);

// ---------- Migration 032 ----------
{
  const sql = read('netlify/database/migrations/032_chat_logs.sql');
  assert.doesNotMatch(sql, /\bdrop\s+(table|column)\b|\balter\s+table\b/i, 'additive only');
  assert.match(sql, /create table if not exists chat_logs/);
  assert.match(sql, /account_id\s+uuid references accounts\(id\) on delete set null/);
  assert.match(sql, /references chat_logs\(id\) on delete cascade/, 'events go with their log');
  assert.match(sql, /'action_offered', 'action_accepted'/);
}

// ---------- Logging and consent ----------
{
  const log = flat(read('src/modules/chat/log.ts'));
  assert.match(log, /if \(!\(await hasImprovementConsent\(\)\)\) \{ if \(existing\) jar\.delete\(CHAT_SESSION_COOKIE\); return null; \}/, 'no ID without consent, and an old one is removed');
  assert.match(log, /httpOnly: true/);
  assert.match(log, /make_interval\(hours => \$\{EVENT_WINDOW_HOURS\}\)/, 'events only on recent logs');
  const faq = flat(read('src/lib/server/chat-host.ts'));
  assert.match(faq, /accountId: a\.impersonatedBy \? null : a\.id/, 'an admin viewing as someone is not logged as them');
  const route = flat(read('src/modules/chat/handlers/chat.ts'));
  assert.match(route, /logQuestion\(\{ question: q, reply, accountId: ctx\.accountId, sessionId: await sessionOf\(ctx\), kbVersion, site: ctx\.site\.key, org: ctx\.site\.org, bot: bot\.id, kb, \}\)/, 'logged with the version that answered (#98)');
  assert.match(route, /\{ \.\.\.reply, bot: botView\(bot\), log \}/);
  const ev = flat(read('src/modules/chat/handlers/chat.ts'));
  assert.match(ev, /sameOrigin\(req\)/);
  assert.match(ev, /rateLimit\(`chat-event:\$\{clientIp\(req\)\}`/);
  assert.match(ev, /parseChatEvent\(/);
}

// ---------- Export and erasure ----------
{
  const queries: string[] = [];
  const tag = ((strings: TemplateStringsArray | string, ...values: unknown[]) => {
    if (!Array.isArray(strings)) return { ident: strings };
    const q = flat(strings.reduce((acc, s, i) => {
      const v = values[i - 1] as { ident?: string } | undefined;
      return acc + (v && typeof v === 'object' && 'ident' in v ? v.ident : '?') + s;
    }));
    if (q.trim()) queries.push(q);
    const result: unknown[] & { count?: number } = q.includes('as purchases') ? [{ purchases: false }] : [];
    result.count = 3;
    return Promise.resolve(result);
  }) as unknown as Record<string, unknown> & ((...a: unknown[]) => Promise<unknown>);
  (tag as unknown as { begin: unknown }).begin = async (fn: (tx: unknown) => Promise<void>) => fn(tag);
  const subject = { accountId: '00000000-0000-4000-8000-000000000001', emails: ['a@b.co'] };
  const out = await data.exportSubject(tag as never, subject);
  assert.ok('chat' in out, 'export includes chat logs');
  assert.ok(queries.some((q) => /from chat_logs l where l\.account_id = \? or lower\(l\.lead_email\) = any\(\?\)/.test(q)));
  queries.length = 0;
  const r = await data.eraseSubject(tag as never, subject);
  assert.equal(r.removed.chat, 9, 'chat logs, chat leads (#96) and Ask Emruz questions (#98)');
  assert.ok(queries.some((q) => /delete from chat_logs where account_id = \? or lower\(lead_email\) = any\(\?\)/.test(q)), 'erasure deletes chat logs');
}

// ---------- Retention ----------
{
  const purge = flat(read('netlify/functions/purge-deleted.mts'));
  assert.match(purge, /delete from chat_logs where at < now\(\) - make_interval\(months => \$\{LOG_RETENTION_MONTHS\}\)/);
  assert.equal(privacyCore.LOG_RETENTION_MONTHS, 13);
}

// ---------- Notice and policy ----------
{
  const widget = flat(read('src/modules/chat/ui/ChatWidget.tsx'));
  assert.match(widget, /Chats are saved to improve answers\./, 'one-line notice in the chat');
  assert.match(widget, /href="\/privacy"/);
  assert.match(widget, /aria-label="Yes, helpful"/);
  assert.match(widget, /aria-label="No, not helpful"/);
  assert.match(widget, /keepalive: true/);
  assert.match(widget, /kind: 'click', target/);

  const policy = flat(read('src/app/privacy/page.tsx'));
  for (const s of ['{ASSISTANT_NAME} chat', 'emruz_chat', 'Chat logs: 13 months', 'only if you allow improvement cookies', 'link these to your account']) {
    assert.ok(policy.includes(s), `policy mentions ${s}`);
  }
  assert.doesNotMatch(policy, /None today/, 'the improvement cookie is listed');
}

console.log('chat-logging tests passed');
