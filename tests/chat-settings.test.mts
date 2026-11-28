// Chat settings (#103): sites, bots and routes for customers. Input checks, the route tester
// matching the chat, scoping to the organization, owners only, the embed's button size and
// privacy link, and migration 040.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-settings.test.mts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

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

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p];
  });
const s = await import('../src/modules/chat/settings-core.ts');
const { pickBot } = await import('../src/modules/chat/routing.ts');

// ---------- Origins ----------
{
  const ok = s.parseOrigins('https://www.Example.com/pricing\nhttps://example.com, https://www.example.com:443 http://localhost:4000');
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.value, ['https://www.example.com', 'https://example.com', 'http://localhost:4000'], 'normalized, paths dropped, no repeats');
  for (const bad of ['http://example.com', 'example.com', 'https://*.example.com', 'https://user:pw@example.com', 'javascript:alert(1)', 'ftp://example.com']) {
    assert.equal(s.parseOrigins(bad).ok, false, `refuses ${bad}`);
  }
  assert.equal(s.parseOrigins(Array.from({ length: 11 }, (_, i) => `https://a${i}.example.com`).join('\n')).ok, false, 'at most 10');
  assert.deepEqual(s.parseOrigins(''), { ok: true, value: [] });
}

// ---------- Privacy link, lead email, keys, bots ----------
{
  assert.deepEqual(s.checkPrivacyUrl(''), { ok: true, value: null });
  assert.deepEqual(s.checkPrivacyUrl(' https://example.com/privacy '), { ok: true, value: 'https://example.com/privacy' });
  for (const bad of ['http://example.com/privacy', '/privacy', 'javascript:alert(1)', `https://example.com/${'a'.repeat(300)}`]) assert.equal(s.checkPrivacyUrl(bad).ok, false, `refuses ${bad.slice(0, 30)}`);
  assert.deepEqual(s.checkEmail(' Sales@Example.com '), { ok: true, value: 'sales@example.com' });
  assert.equal(s.checkEmail('not an email').ok, false);
  assert.equal(s.checkKey('support', 'bot').ok, true);
  assert.equal(s.checkKey('Support Bot', 'bot').ok, false);
  const b = s.checkBot({ name: '  Support  ', greeting: '', color: '#0F766E', launcher: ' Need help? ' });
  assert.ok(b.ok);
  if (b.ok) assert.deepEqual(b.value, { name: 'Support', greeting: null, color: '#0f766e', launcher: 'Need help?' });
  assert.equal(s.checkBot({ name: 'x', greeting: '', color: 'red', launcher: '' }).ok, false, 'hex colors only');
  assert.equal(s.checkBot({ name: 'x', greeting: '', color: '', launcher: 'x'.repeat(31) }).ok, false, 'short button text');
  assert.equal(s.checkBot({ name: '', greeting: '', color: '', launcher: '' }).ok, false);
}

// ---------- Routes, and the tester matching the chat ----------
{
  const bots = ['general', 'support', 'docs'];
  const rules = [
    { match: 'prefix' as const, path: '/support', bot: 'support' },
    { match: 'pattern' as const, path: '/docs/*/install', bot: 'docs' },
    { match: 'prefix' as const, path: '', bot: '' },
  ];
  const r = s.checkRoutes(rules, bots);
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.value.length, 2, 'empty rows are dropped');
  assert.equal(s.checkRoutes([{ match: 'prefix', path: 'support', bot: 'support' }], bots).ok, false, 'paths start with /');
  assert.equal(s.checkRoutes([{ match: 'prefix', path: '/a/../b', bot: 'support' }], bots).ok, false);
  assert.equal(s.checkRoutes([{ match: 'prefix', path: '/a/*', bot: 'support' }], bots).ok, false, 'a * needs pattern');
  assert.equal(s.checkRoutes([{ match: 'prefix', path: '/a', bot: 'another-orgs-bot' }], bots).ok, false, 'own bots only');
  assert.equal(s.checkRoutes([{ match: 'prefix', path: '/a"><script>', bot: 'support' }], bots).ok, false);
  assert.equal(s.checkRoutes(Array.from({ length: 51 }, () => ({ match: 'prefix' as const, path: '/a', bot: 'support' })), bots).ok, false);
  if (r.ok) {
    for (const p of ['/support', '/support/billing', '/docs/v2/install', '/docs/v2/beta/install', '/', '/supported']) {
      const routes = r.value.map((x, i) => ({ position: (i + 1) * 10, ...x }));
      assert.equal(s.testRoute(r.value, p, bots, 'general'), pickBot({ routes, path: p, forced: null, bots, fallback: 'general' }), `tester and chat agree on ${p}`);
    }
    assert.equal(s.testRoute(r.value, '/support/x', bots, 'general'), 'support');
    assert.equal(s.testRoute(r.value, '/supported', bots, 'general'), 'general');
  }
  assert.equal(s.embedSnippet('https://emruz.com', 'acme'), '<script src="https://emruz.com/chat/embed.js" data-site="acme" async></script>');
  assert.throws(() => s.embedSnippet('https://emruz.com', 'a"><b>'), 'only checked keys go in the snippet');
}

// ---------- Scoping and owners ----------
{
  const src = read('src/modules/chat/org-settings.ts');
  const fns = src.split(/\nexport (?:async )?function /).slice(1);
  for (const fn of fns) {
    const name = fn.slice(0, fn.indexOf('('));
    assert.match(flat(fn.slice(0, fn.indexOf("{"))), /^\w+\( ?ctx: OrgCtx/, `${name} takes the member's context`);
    for (const q of fn.match(/`[^`]*\b(from|into|update)\s+chat_[a-z_]+[^`]*`/g) ?? []) {
      const sql = flat(q);
      if (/delete from chat_routes where site = \$\{site\}/.test(sql) || /insert into chat_routes/.test(sql)) continue; // inside the transaction that checked the site is ours
      assert.match(sql, /\$\{ctx\.org\}|s\.org = b\.org/, `${name}: one organization: ${sql.slice(0, 90)}`);
    }
    if (/^(saveSite|saveBot|createKb|saveRoutes)$/.test(name)) assert.match(flat(fn), /ownerOnly\(ctx\);/, `${name} is for owners`);
  }
  assert.match(flat(src), /const \[s\] = await tx`select key from chat_sites where key = \$\{site\} and org = \$\{ctx\.org\} for update`; if \(!s\) return false;/, "routes only for the organization's own site");
  assert.match(flat(src), /on conflict \(key\) do nothing returning key/, "a new site can't take over another organization's key");
  assert.match(flat(src), /This bot is used on/, "a bot in use can't be turned off");
  assert.match(flat(src), /from chat_kbs where org = \$\{ctx\.org\} and source = 'db' and key = any/, 'bots answer from their own knowledge bases');

  const actions = read('src/app/chat-admin/settings-actions.ts');
  for (const fn of actions.split(/\nexport async function /).slice(1)) {
    assert.match(flat(fn), /await member\(org, back, \{ write: true, owner: true \}\)/, `${fn.slice(0, fn.indexOf('('))}: owners, recent sign-in`);
  }
  for (const f of walk('src/app/chat-admin/[org]/settings').filter((x) => x.endsWith('page.tsx'))) {
    const p = read(f);
    assert.match(p, /await member\(/, `${f} checks membership`);
    assert.doesNotMatch(p, /style=\{/, `${f}: no inline styles, which the CSP blocks on server-rendered pages`);
  }
  for (const f of ['src/app/chat-admin/SiteForm.tsx', 'src/app/chat-admin/BotForm.tsx', 'src/app/chat-admin/[org]/settings/site/[site]/routes/page.tsx']) {
    const p = read(f);
    assert.ok(p.indexOf('<SaveBar') > p.indexOf('<form action'), `${f}: SaveBar at the top of the form`);
  }
}

// ---------- The chat: button text, color, size and privacy link ----------
{
  const widget = flat(read('src/modules/chat/ui/ChatWidget.tsx'));
  assert.match(widget, /if \(\(!open && !embed\) \|\| loadedFor\.current === want\) return;/, 'embedded, the bot loads before the chat opens');
  assert.match(widget, /<span>\{bot\?\.launcher \?\? 'Questions\?'\}<\/span>/);
  assert.match(widget, /href=\{privacy \?\? `\$\{embed\.origin\}\/privacy`\}/, "the customer's privacy page when set");
  assert.match(widget, /embed\.onSize\(Math\.ceil\(r\.width\), Math\.ceil\(r\.height\)\)/);
  assert.match(flat(read('src/modules/chat/handlers/chat.ts')), /const privacy = ctx\.embedded \? ctx\.site\.privacy_url : null;/, 'only for embedded sites');

  const { EMBED_SCRIPT } = await import('../src/modules/chat/handlers/embed.ts');
  const listeners: ((e: { origin: string; source: unknown; data: unknown }) => void)[] = [];
  const frameWindow = { postMessage() {} };
  const iframe: Record<string, unknown> = { style: {}, contentWindow: frameWindow, setAttribute() {} };
  const win: Record<string, unknown> = {
    location: { pathname: '/' },
    setInterval() {},
    innerWidth: 1280,
    innerHeight: 900,
    addEventListener: (t: string, fn: (e: never) => void) => t === 'message' && listeners.push(fn),
    URL,
    Math,
  };
  win.window = win;
  win.document = { currentScript: { src: 'https://emruz.com/chat/embed.js', getAttribute: (n: string) => (n === 'data-site' ? 'acme' : null) }, createElement: () => iframe, body: { appendChild() {} } };
  vm.runInNewContext(EMBED_SCRIPT, win);
  const st = iframe.style as Record<string, string>;
  const send = (data: unknown, origin = 'https://emruz.com', source: unknown = frameWindow) => listeners.forEach((l) => l({ origin, source, data }));
  send({ type: 'emruz-chat:size', width: 140, height: 44 });
  assert.equal(st.width, '156px', 'the frame fits the button');
  assert.equal(st.height, '60px');
  send({ type: 'emruz-chat:size', width: 5000, height: 5000 });
  assert.equal(st.width, '320px', 'within limits');
  assert.equal(st.height, '96px');
  send({ type: 'emruz-chat:size', width: 10, height: 10 }, 'https://evil.example');
  assert.equal(st.width, '320px', 'only the chat frame can resize it');
  send({ type: 'emruz-chat:size', width: '9999px', height: 44 });
  assert.equal(st.width, '320px', 'numbers only');
}

// ---------- Migration 040 ----------
{
  const m = read('netlify/database/migrations/040_chat_settings.sql');
  assert.doesNotMatch(m, /\bdrop\b|\brename\b|alter column|not null/i, 'optional columns only, so a rollback works');
  assert.match(m, /alter table chat_sites add column if not exists privacy_url text/);
  assert.match(m, /alter table chat_bots add column if not exists launcher text/);
}

console.log('chat settings tests passed');
