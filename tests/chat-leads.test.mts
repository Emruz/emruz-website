// Chat bot leads, call requests and routing (#96).
// Run: node --conditions=react-server --experimental-strip-types tests/chat-leads.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { CALL_WINDOWS, LEAD_TOPICS, MAX_SLOTS, isTimeZone, leadEmail, leadRoute, parseLead, routeAddress } = await import('../src/modules/chat/core.ts');
const { resolveSettings, settingDef } = await import('../src/lib/server/settings-core.ts');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');

const NOW = new Date('2026-11-27T20:00:00Z'); // 12:00 in Los Angeles, 2026-11-28 in Tokyo
const LOG = '0b1c2d3e-4f50-4a61-8b72-9c8d7e6f5a4b';
const base = { name: ' Ann Lee ', email: ' Ann@Example.com ', company: 'Acme', topic: 'sales' };

// ---------- Leads ----------
{
  const r = parseLead({ kind: 'lead', ...base, note: 'Hi\u0000 there', log: LOG.toUpperCase() }, NOW);
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.lead, {
      kind: 'lead', name: 'Ann Lee', email: 'ann@example.com', company: 'Acme', topic: 'sales', timeZone: null, slots: [], note: 'Hi there', log: LOG,
    });
  }
  const err = (b: Record<string, unknown>) => {
    const x = parseLead(b, NOW);
    assert.equal(x.ok, false, JSON.stringify(b));
    return x.ok ? '' : x.error;
  };
  assert.match(err({ kind: 'lead', ...base, name: '  ' }), /name/);
  const lines = parseLead({ kind: 'lead', ...base, name: 'A\nB', note: 'one\r\ntwo' }, NOW);
  assert.ok(lines.ok && lines.lead.name === 'A B' && lines.lead.note === 'one\ntwo', 'line breaks kept in the note only');
  assert.match(err({ kind: 'lead', ...base, email: 'nope' }), /email/);
  assert.match(err({ kind: 'lead', ...base, email: 'a@b.co, c@d.co' }), /email/, 'one address only');
  assert.match(err({ kind: 'lead', ...base, topic: 'toString' }), /topic/);
  assert.match(err({ kind: 'lead', ...base, topic: '__proto__' }), /topic/);
  err({ kind: 'spam', ...base });
  err(null as never);
  const long = parseLead({ kind: 'lead', ...base, name: 'x'.repeat(500), company: '', note: 'n'.repeat(5000), log: 'not-a-uuid' }, NOW);
  assert.ok(long.ok && long.lead.name.length === 120 && long.lead.note!.length === 1000 && long.lead.company === null && long.lead.log === null);
}

// ---------- Call requests ----------
{
  const call = (x: Record<string, unknown>) => parseLead({ kind: 'call', ...base, timeZone: 'America/Los_Angeles', ...x }, NOW);
  const ok = call({ slots: [{ day: '2026-12-02', window: 'afternoon' }, { day: '2026-11-27', window: 'morning' }, { day: '2026-12-02', window: 'afternoon' }] });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.deepEqual(ok.lead.slots, [{ day: '2026-11-27', window: 'morning' }, { day: '2026-12-02', window: 'afternoon' }], 'sorted, no repeats, today allowed');
    assert.equal(ok.lead.timeZone, 'America/Los_Angeles');
  }
  const bad = (x: Record<string, unknown>, re: RegExp) => {
    const r = call(x);
    assert.ok(!r.ok && re.test(r.error), `${JSON.stringify(x)} -> ${r.ok ? 'ok' : r.error}`);
  };
  bad({ slots: [] }, /at least one/);
  bad({ slots: [{ day: '2026-11-26', window: 'morning' }] }, /from today/);
  bad({ slots: [{ day: '2027-03-01', window: 'morning' }] }, /from today/);
  bad({ slots: [{ day: '2026-02-30', window: 'morning' }] }, /at least one/);
  bad({ slots: [{ day: '2026-12-01', window: 'midnight' }] }, /at least one/);
  bad({ slots: [1, 2, 3, 4].map((d) => ({ day: `2026-12-0${d}`, window: 'morning' })) }, new RegExp(`up to ${MAX_SLOTS}`));
  bad({ timeZone: 'Mars/Olympus', slots: [{ day: '2026-12-01', window: 'morning' }] }, /time zone/);
  bad({ timeZone: undefined, slots: [{ day: '2026-12-01', window: 'morning' }] }, /time zone/);
  // "Today" is the visitor's own day
  assert.ok(parseLead({ kind: 'call', ...base, timeZone: 'Asia/Tokyo', slots: [{ day: '2026-11-28', window: 'morning' }] }, NOW).ok);
  assert.ok(!parseLead({ kind: 'call', ...base, timeZone: 'Asia/Tokyo', slots: [{ day: '2026-11-27', window: 'morning' }] }, NOW).ok);
  assert.ok(isTimeZone('UTC') && isTimeZone('Europe/London') && !isTimeZone('../etc') && !isTimeZone(''));
}

// ---------- Routing ----------
{
  assert.equal(leadRoute('call', 'motiv'), 'sales', 'calls go to sales');
  assert.equal(leadRoute('lead', 'sales'), 'sales');
  assert.equal(leadRoute('lead', 'motiv'), 'support');
  assert.equal(leadRoute('lead', 'kits'), 'support');
  assert.equal(leadRoute('lead', 'other'), 'contact');
  assert.equal(leadRoute('lead', 'unknown'), 'contact');
  for (const t of Object.keys(LEAD_TOPICS)) assert.match(t, /^[a-z]{1,20}$/, 'fits the migration check');

  const defaults = resolveSettings({});
  assert.equal(routeAddress('sales', defaults), 'sales@emruz.com');
  assert.equal(routeAddress('support', defaults), 'support@emruz.com');
  assert.equal(routeAddress('contact', defaults), 'info@emruz.com');
  const set = resolveSettings({ sales_to: 'leads@emruz.com', support_to: 'help@emruz.com' });
  assert.equal(routeAddress('sales', set), 'leads@emruz.com');
  assert.equal(routeAddress('support', set), 'help@emruz.com');
  assert.equal(settingDef('sales_to')!.env, undefined, 'set on /admin/settings, not an environment variable');
  assert.equal(settingDef('support_to')!.group, 'Email');
}

// ---------- Notification email ----------
{
  const r = parseLead({ kind: 'call', ...base, timeZone: 'Europe/London', note: 'Ring me', slots: [{ day: '2026-12-01', window: 'midday' }] }, NOW);
  assert.ok(r.ok);
  if (r.ok) {
    const m = leadEmail(r.lead, { question: 'Do you do SOC 2?', adminUrl: 'https://emruz.com/admin/leads' });
    assert.equal(m.subject, 'Call request: Services, assessments or a quote from Ann Lee');
    for (const s of ['Email: ann@example.com', 'Time zone: Europe/London', `2026-12-01, ${CALL_WINDOWS.midday}`, 'Ring me', 'Asked the chat: Do you do SOC 2?', '/admin/leads']) {
      assert.ok(m.text.includes(s), s);
    }
  }
}

// ---------- Migration 033 ----------
{
  const sql = read('netlify/database/migrations/033_chat_leads.sql');
  assert.doesNotMatch(sql, /\bdrop\s+(table|column)\b|\balter\s+table\b/i, 'additive only');
  assert.match(sql, /create table if not exists chat_leads/);
  assert.match(sql, /confirm_token_hash\s+text unique/);
  assert.match(sql, /references chat_logs\(id\) on delete set null/);
}

// ---------- Wiring ----------
{
  const route = flat(read('src/modules/chat/handlers/chat.ts'));
  assert.match(route, /sameOrigin\(req\)/);
  assert.match(route, /if \(!\(await passesBotCheck\(\{ get: \(k: string\) => body\[k\] \}\)\)\) return Response\.json\(\{ ok: true \}/, 'honeypot and bot check pretend success (#160)');
  assert.match(route, /parseLead\(body\)/);
  assert.doesNotMatch(route, /captcha|recaptcha|hcaptcha|turnstile/i, 'no third-party CAPTCHA');

  const leads = flat(read('src/modules/chat/leads.ts'));
  for (const k of ['chat-lead:ip:', 'chat-lead:email:', 'chat-lead:visitor:']) assert.ok(leads.includes(k), `rate limit ${k}`);
  assert.match(leads, /sha256\(token\)/, 'only the token hash is stored');
  assert.match(leads, /status = 'unconfirmed'/);
  assert.match(leads, /routeAddress\(leadRoute\(l\.kind, l\.topic\), settings\)/, 'routed by topic from site settings');
  assert.match(leads, /replyTo: l\.email/);
  assert.match(leads, /update chat_logs set lead_email/, 'chat questions linked to the confirmed email');
  assert.doesNotMatch(leads, /process\.env/, 'addresses come from settings');

  const confirm = flat(read('src/app/chat/confirm/page.tsx'));
  assert.match(confirm, /<form action=\{confirmChatLead\}>/, 'confirmed by a button, not by opening the link');

  const admin = flat(read('src/app/admin/leads/page.tsx'));
  assert.match(admin, /if \(!isAdmin\(account\)\) notFound\(\)/);
  assert.match(read('src/components/AccountMenu.tsx'), /href: '\/admin\/leads'/);

  const form = flat(read('src/modules/chat/ui/ChatLeadForm.tsx'));
  assert.match(form, /<SaveBar label=/, 'several fields: SaveBar at the top');
  assert.match(form, /<BotCheck \/>/, 'honeypot field and bot check (#160)');
  assert.match(form, /bot_check: f\.get\('bot_check'\)/, 'the answer is posted');
  assert.match(read('src/modules/chat/ui/BotCheck.tsx'), /name="website" tabIndex=\{-1\}/, 'honeypot field');
  for (const [v] of Object.entries(LEAD_TOPICS)) assert.ok(form.includes(`['${v}',`), `form offers topic ${v}`);
  for (const [v, l] of Object.entries(CALL_WINDOWS)) assert.ok(form.includes(`['${v}', '${l}']`), `form offers window ${v}`);
  assert.match(form, /Intl\.supportedValuesOf\('timeZone'\)/);
  const widget = flat(read('src/modules/chat/ui/ChatWidget.tsx'));
  assert.match(widget, /if \(x\.form\) return onForm\(x\.form, reply\.log\)/, 'request-call action opens the form');
  assert.match(widget, /Leave your details/);

  const purge = flat(read('netlify/functions/purge-deleted.mts'));
  assert.match(purge, /delete from chat_leads where status = 'unconfirmed'/);
  assert.match(purge, /delete from chat_leads where created_at < now\(\) - make_interval\(months => \$\{LOG_RETENTION_MONTHS\}\)/);
  assert.match(purge, /const LEAD_UNCONFIRMED_DAYS = 7;/);
  const data = flat(read('src/lib/privacy/data.ts'));
  assert.match(data, /from chat_leads where account_id = \$\{s\.accountId\} or lower\(email\) = any/);
  assert.match(data, /delete from chat_leads where account_id/);
  const policy = flat(read('src/app/privacy/page.tsx'));
  assert.ok(policy.includes('Details and call requests left in the chat: 13 months'));
}

console.log('chat-leads tests passed');
