// Chat module (#99): the boundary between the module and the site, the host adapter, the embed
// (script, iframe handshake, frame headers), site keys on rows, visitor tokens and search scoring.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-module.test.mts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { SignJWT } from 'jose';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p];
  });
const importsOf = (src: string) => [...src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+'([^']+)'|import\(\s*'([^']+)'\s*\)|(?:^|\n)import\s+'([^']+)'/g)].map((m) => m[1] ?? m[2] ?? m[3]);

const MODULE = 'src/modules/chat';
const moduleFiles = walk(MODULE).filter((f) => /\.(ts|tsx)$/.test(f));

// ---------- Boundary: the module reaches the site only through @chat-host ----------
{
  const allowed = /^(node:|server-only$|next\/|react$|lucide-react$|jose$|postgres$|@chat-host$|@huggingface\/transformers$)/;
  assert.ok(moduleFiles.length >= 20, 'module files found');
  for (const f of moduleFiles) {
    for (const spec of importsOf(read(f))) {
      if (spec.startsWith('.')) {
        const target = path.relative(path.join(root, MODULE), path.resolve(path.dirname(path.join(root, f)), spec));
        assert.ok(!target.startsWith('..'), `${f}: ${spec} leaves the module`);
        continue;
      }
      assert.match(spec, allowed, `${f}: imports ${spec}, which is site code or a new dependency`);
      if (spec === '@chat-host') assert.equal(f, `${MODULE}/host.ts`, 'only host.ts imports the host adapter');
    }
    assert.doesNotMatch(read(f), /@\/(lib|components|app|content)\//, `${f}: no site paths`);
    for (const m of read(f).matchAll(/process\.env\.([A-Z_]+)/g)) {
      assert.match(m[1], /^(KB_[A-Z_]+|EMRUZ_BUILD_ID|CHAT_MATCHING)$/, `${f}: reads ${m[1]}; site settings come from the host`);
    }
  }
  const ts = JSON.parse(read('tsconfig.json'));
  assert.deepEqual(ts.compilerOptions.paths['@chat-host'], ['./src/lib/server/chat-host.ts']);

  // The site uses the module's entry points only (the adapter may use its types and audiences)
  for (const f of walk('src').filter((x) => /\.(ts|tsx)$/.test(x) && !x.startsWith(MODULE))) {
    for (const spec of importsOf(read(f))) {
      if (!spec.startsWith('@/modules/chat')) continue;
      const ok = spec === '@/modules/chat' || spec === '@/modules/chat/ui' || (f === 'src/lib/server/chat-host.ts' && /^@\/modules\/chat\/(host|core)$/.test(spec));
      assert.ok(ok, `${f}: imports ${spec}; use @/modules/chat or @/modules/chat/ui`);
    }
  }
  for (const old of ['src/lib/server/chat', 'src/lib/server/kb', 'src/lib/chat-digest.ts', 'src/components/ChatWidget.tsx']) {
    assert.throws(() => statSync(path.join(root, old)), `${old} moved into the module`);
  }

  // App routes are the module's handlers
  const routes: [string, RegExp][] = [
    ['src/app/api/chat/route.ts', /export \{ chatGet as GET, chatPost as POST \} from '@\/modules\/chat';/],
    ['src/app/api/chat/event/route.ts', /export \{ chatEventPost as POST \} from '@\/modules\/chat';/],
    ['src/app/api/chat/lead/route.ts', /export \{ chatLeadPost as POST \} from '@\/modules\/chat';/],
    ['src/app/api/kb/v1/ask/route.ts', /export \{ kbAskPost as POST, kbOptions as OPTIONS \} from '@\/modules\/chat';/],
    ['src/app/chat/embed.js/route.ts', /export \{ embedScriptGet as GET \} from '@\/modules\/chat';/],
  ];
  for (const [f, re] of routes) assert.match(read(f), re, f);

  const host = flat(read('src/lib/server/chat-host.ts'));
  assert.match(host, /const host: ChatHost = \{/, 'the adapter is checked against the interface');
  assert.match(host, /siteKey: 'emruz'/);
  assert.match(host, /export default host;/);
  console.log('chat module boundary checks passed');
}

// ---------- Migration 036: additive, every existing row is the host's ----------
{
  const m = read('netlify/database/migrations/036_chat_sites.sql');
  assert.doesNotMatch(m, /\bdrop\b|\brename\b|alter column/i, 'additive only, so a rollback works');
  for (const t of ['chat_logs', 'chat_leads', 'ask_emruz', 'kb_versions', 'kb_entries', 'chat_pages', 'chat_review_done']) {
    assert.match(m, new RegExp(`alter table ${t}\\s+add column if not exists site text not null default 'emruz';`), `${t} gets a site key`);
  }
  assert.match(m, /insert into chat_sites \(key, name\) values \('emruz', 'Emruz'\) on conflict \(key\) do nothing;/);
  assert.match(flat(read(`${MODULE}/log.ts`)), /insert into chat_logs \(site, org, bot, kb, question/, 'chat logs carry the site');
  assert.match(flat(read(`${MODULE}/leads.ts`)), /insert into chat_leads \(site, org, bot, kind/, 'leads carry the site');
  assert.match(flat(read(`${MODULE}/handlers/kb.ts`)), /insert into ask_emruz \(site, account_id/);
}

// ---------- Visitor tokens from other sites ----------
{
  const { visitorAudiences } = await import('../src/modules/chat/embed-core.ts');
  const site = { key: 'acme', visitor_key: 'k'.repeat(40) };
  const key = new TextEncoder().encode(site.visitor_key);
  const sign = (claims: Record<string, unknown>, opts: { aud?: string; exp?: string; k?: Uint8Array; alg?: string } = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: opts.alg ?? 'HS256' })
      .setAudience(opts.aud ?? 'acme')
      .setIssuedAt()
      .setExpirationTime(opts.exp ?? '1h')
      .sign(opts.k ?? key);
  assert.deepEqual(await visitorAudiences(site, null), ['public']);
  assert.deepEqual(await visitorAudiences(site, await sign({ audiences: ['customer'] })), ['public', 'customer']);
  assert.deepEqual(await visitorAudiences(site, await sign({ audiences: ['customer', 'partner', 'staff', 'admin'] })), ['public', 'customer', 'partner'], 'never staff or admin');
  assert.deepEqual(await visitorAudiences(site, await sign({ audiences: ['customer'] }, { aud: 'other' })), ['public'], 'a token for another site');
  assert.deepEqual(await visitorAudiences(site, await sign({ audiences: ['customer'] }, { k: new TextEncoder().encode('x'.repeat(40)) })), ['public'], 'wrong key');
  assert.deepEqual(await visitorAudiences(site, await sign({ audiences: ['customer'] }, { exp: '-1m' })), ['public'], 'expired');
  assert.deepEqual(await visitorAudiences({ ...site, visitor_key: null }, await sign({ audiences: ['customer'] })), ['public'], 'site without a key');
  assert.deepEqual(await visitorAudiences(site, 'a'.repeat(3000)), ['public'], 'oversized');
  const sites = flat(read(`${MODULE}/sites.ts`));
  assert.match(sites, /return \{ site, embedded: true, accountId: null, audiences, signedIn: audiences\.includes\('customer'\) \};/, 'an embedded visitor is never an Emruz account');
  console.log('visitor token checks passed');
}

// ---------- Embed script ----------
{
  const { EMBED_SCRIPT } = await import('../src/modules/chat/handlers/embed.ts');
  assert.doesNotMatch(EMBED_SCRIPT, /eval\(|new Function|innerHTML|document\.write|setAttribute\('style'|cssText/, 'nothing a strict CSP blocks');
  assert.doesNotMatch(EMBED_SCRIPT, /postMessage\([^)]*'\*'\)/, 'the page only talks to the chat origin');

  // Run it against a small fake page
  const listeners: ((e: { origin: string; source: unknown; data: unknown }) => void)[] = [];
  const posted: { msg: unknown; to: string }[] = [];
  const frameWindow = { postMessage: (msg: unknown, to: string) => posted.push({ msg, to }) };
  const appended: Record<string, unknown>[] = [];
  const iframe: Record<string, unknown> = { style: {}, contentWindow: frameWindow, setAttribute() {} };
  const intervals: (() => void)[] = [];
  const win: Record<string, unknown> = {
    location: { pathname: '/pricing' },
    setInterval: (fn: () => void) => intervals.push(fn),
    innerWidth: 1280,
    innerHeight: 900,
    addEventListener: (type: string, fn: (e: never) => void) => type === 'message' && listeners.push(fn),
  };
  const document = {
    currentScript: { src: 'https://emruz.com/chat/embed.js', getAttribute: (n: string) => ({ 'data-site': 'acme', 'data-visitor': null, 'data-bot': 'sales' })[n] ?? null },
    createElement: () => iframe,
    body: { appendChild: (el: Record<string, unknown>) => appended.push(el) },
  };
  win.window = win;
  win.document = document;
  win.URL = URL;
  win.Math = Math;
  vm.runInNewContext(EMBED_SCRIPT, win);
  assert.equal(appended.length, 1);
  assert.equal(iframe.src, 'https://emruz.com/chat/embed?site=acme');
  const style = iframe.style as Record<string, string>;
  assert.equal(style.width, '72px', 'starts as the launcher');
  const send = (origin: string, source: unknown, data: unknown) => listeners.forEach((l) => l({ origin, source, data }));
  send('https://evil.example', frameWindow, { type: 'emruz-chat:ready' });
  send('https://emruz.com', {}, { type: 'emruz-chat:ready' });
  assert.equal(posted.length, 0, 'messages from anywhere but the chat frame are ignored');
  send('https://emruz.com', frameWindow, { type: 'emruz-chat:ready' });
  assert.equal(JSON.stringify(posted[0]), JSON.stringify({ msg: { type: 'emruz-chat:hello', site: 'acme', visitor: null, path: '/pricing', bot: 'sales' }, to: 'https://emruz.com' }));
  send('https://emruz.com', frameWindow, { type: 'emruz-chat:open', open: true });
  assert.equal(style.width, '384px', 'opens to the panel');
  (win.EmruzChat as { setVisitor(t: string): void }).setVisitor('tok');
  assert.equal((posted.at(-1) as { msg: { visitor: string } }).msg.visitor, 'tok');
  // A single-page site moves: the chat hears the new path (#100)
  (win.location as { pathname: string }).pathname = '/support/billing';
  intervals.forEach((fn) => fn());
  assert.equal(JSON.stringify(posted.at(-1)), JSON.stringify({ msg: { type: 'emruz-chat:page', path: '/support/billing' }, to: 'https://emruz.com' }));
  const sent = posted.length;
  intervals.forEach((fn) => fn());
  assert.equal(posted.length, sent, 'nothing sent while the path stays the same');
  win.innerWidth = 375;
  send('https://emruz.com', frameWindow, { type: 'emruz-chat:open', open: true });
  assert.equal(style.width, '100vw', 'full screen on a phone');
  send('https://emruz.com', frameWindow, { type: 'emruz-chat:open', open: false });
  assert.equal(style.width, '72px');

  // A bad site key adds nothing
  const appended2: unknown[] = [];
  const win2: Record<string, unknown> = { location: { pathname: '/' }, setInterval() {}, innerWidth: 1280, innerHeight: 900, addEventListener() {}, URL, Math };
  win2.window = win2;
  win2.document = { currentScript: { src: 'https://emruz.com/chat/embed.js', getAttribute: () => '../x' }, createElement: () => ({ style: {}, setAttribute() {} }), body: { appendChild: (e: unknown) => appended2.push(e) } };
  vm.runInNewContext(EMBED_SCRIPT, win2);
  assert.equal(appended2.length, 0, 'a bad site key adds no frame');
  console.log('embed script checks passed');
}

// ---------- The iframe and its headers ----------
{
  const frame = flat(read(`${MODULE}/ui/EmbedFrame.tsx`));
  assert.match(frame, /if \(e\.source !== window\.parent \|\| !allowedOrigins\.includes\(e\.origin\)\) return;/, 'hello only from an allowed origin');
  assert.match(frame, /if \(!embed\) return null;/, 'blank until the handshake, so it cannot be clickjacked elsewhere');
  assert.match(frame, /postMessage\(\{ type: 'emruz-chat:open', open \}, parent\.origin\)/, 'open state goes only to the checked origin');
  const page = flat(read('src/app/chat/embed/page.tsx'));
  assert.match(page, /if \(!site \|\| !site\.allowed_origins\.length\) return null;/, 'unknown sites and sites with no origins get nothing');
  assert.match(page, /robots: \{ index: false, follow: false \}/);

  const proxy = flat(read('src/proxy.ts'));
  assert.match(proxy, /export const EMBED_PATH = '\/chat\/embed';/);
  assert.match(proxy, /const embed = request\.nextUrl\.pathname === EMBED_PATH;/);
  assert.match(proxy, /buildCsp\(\{ nonce, isDev, embed \}\)/, 'the CSP knows when the page is the embed');
  assert.match(flat(read('src/lib/csp.ts')), /embed \? `frame-ancestors \*` : `frame-ancestors 'none'`/, 'only the embed may be framed');
  assert.match(proxy, /else requestHeaders\.delete\('x-chat-embed'\)/, 'a visitor cannot ask for the bare layout elsewhere');
  const config = flat(read('next.config.ts'));
  assert.match(config, /\{ source: '\/\(\(\?!chat\/embed\$\)\.\*\)', headers: securityHeaders \}/);
  assert.match(config, /const securityHeaders = \[\.\.\.baseHeaders, \{ key: 'X-Frame-Options', value: 'DENY' \}\];/);
  const layout = flat(read('src/app/layout.tsx'));
  assert.match(layout, /if \(\(await headers\(\)\)\.get\("x-chat-embed"\) === "1"\)/);
  assert.match(layout, /<ChatWidget \/>/);

  const widget = flat(read(`${MODULE}/ui/ChatWidget.tsx`));
  assert.match(widget, /headers: chatHeaders\(embed, \{ 'content-type': 'application\/json' \}\)/, 'embedded requests carry the site');
  assert.match(widget, /if \(embed\) openFromEmbed\(embed, x\.href\);/, 'actions open on the embedding site, not in the frame');
  // Links go to the customer's own site in the same tab, never back to the chat host (#100)
  const embedUi = flat(read(`${MODULE}/ui/embed.tsx`));
  assert.match(embedUi, /export const pageUrl = \(embed: ChatEmbed, href: string\) => \(sitePath\(href\) \? `\$\{embed\.pageOrigin\}\$\{href\}` : href\);/);
  assert.match(embedUi, /if \(sitePath\(href\)\) window\.open\(pageUrl\(embed, href\), '_top'\);/);
  assert.doesNotMatch(embedUi, /embed\.origin\}\$\{href/, 'no link is built on the chat host');
  assert.match(frame, /pageOrigin: parent\.origin,/, 'the page origin is the one the handshake checked');
  const chat = flat(read(`${MODULE}/handlers/chat.ts`));
  assert.match(chat, /const sessionOf = \(ctx: RequestContext\) => \(ctx\.embedded \? Promise\.resolve\(null\) : chatSessionId\(\)\);/, 'no browser ID for embedded visitors');
  assert.match(chat, /\?\? forbidden\(\{ error: 'unknown_site' \}\)/, 'unknown sites are refused');
  console.log('embed frame checks passed');
}

// ---------- Search: synonym-only matches count less (#99) ----------
{
  const core = await import('../src/modules/chat/core.ts');
  const { confidence, matchScore, chooseAnswer, ANSWER_AT, NO_EXACT_CAP, byMatch } = core;
  // "do you support hipaa": the entry matches "help" and "compliance", neither word itself
  const guess = { hits: 2, exact: 0, rank: 0.9 };
  assert.ok(confidence(guess, 2) <= NO_EXACT_CAP && confidence(guess, 2) < ANSWER_AT, 'no confident answer from synonyms alone');
  assert.equal(chooseAnswer([guess], [], 2).kind, 'none');
  // "how much does motiv cost": motiv matches as itself, cost through price
  assert.equal(matchScore({ hits: 2, exact: 1, rank: 0 }), 1.5);
  assert.ok(confidence({ hits: 2, exact: 1, rank: 0.3 }, 2) >= ANSWER_AT);
  // Words matched as themselves beat the same number through synonyms
  const a = { hits: 2, exact: 2, rank: 0.1 };
  const b = { hits: 2, exact: 0, rank: 0.9 };
  assert.deepEqual([b, a].sort(byMatch), [a, b]);
  // Hits without exact counts (older callers) count as exact
  assert.equal(matchScore({ hits: 2, rank: 0 }), 2);
  const answers = flat(read(`${MODULE}/answers.ts`));
  assert.equal((answers.match(/\.sort\(byWeightedMatch\(weights\.(faqs|pages)\)\)/g) ?? []).length, 2, 'entries and pages are ordered by the weighted match');
  console.log('search scoring checks passed');
}

// ---------- Publish shows its result ----------
{
  const btn = flat(read('src/app/admin/faq/PublishButton.tsx'));
  assert.match(btn, /useActionState<PublishState, FormData>\(\(\) => publishVersion\(\), null\)/);
  assert.match(btn, /role=\{state\.ok \? 'status' : 'alert'\}/);
  const actions = flat(read('src/app/admin/faq/actions.ts'));
  assert.match(actions, /export async function publishVersion\(\): Promise<PublishState> \{/);
  assert.doesNotMatch(actions.slice(actions.indexOf('export async function publishVersion'), actions.indexOf('export async function refreshKb')), /redirect\(/, 'no redirect to lose the message');
}

console.log('chat module tests passed');
