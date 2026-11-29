#!/usr/bin/env node
// Chat module demo (#99): another site on another origin that embeds the chat, under a strict CSP.
//
//   npm run local            (in one terminal: the site on http://localhost:3000)
//   npm run chat:demo        (in another: the demo site on http://localhost:4000)
//   DEMO_OWNER=you@example.com npm run chat:demo   (also makes you an owner, for /chat-admin/demo)
//
// Adds or resets a 'demo' organization (#100): site 'demo' (allowed origin http://localhost:4000),
// three knowledge bases with a published v1, and three bots routed by path: /support gets
// Support, /products/a gets Product A, everything else Demo Co. Then serves a plain page that
// loads /chat/embed.js, with a button that changes the path the way a single-page site does.
// Local only: it refuses to run unless DATABASE_URL points at localhost.
import http from 'node:http';
import crypto from 'node:crypto';
import postgres from 'postgres';

const CHAT = (process.env.CHAT_ORIGIN || 'http://localhost:3000').replace(/\/$/, '');
const PORT = Number(process.env.DEMO_PORT || 4000);
const ORIGIN = `http://localhost:${PORT}`;
const url = process.env.DATABASE_URL || 'postgres://localhost/emruz';
if (!['localhost', '127.0.0.1', '::1'].includes(new URL(url).hostname)) {
  console.error('chat:demo only runs against a local database.');
  process.exit(1);
}

const key = crypto.randomBytes(32).toString('base64url');
const sql = postgres(url, { max: 1, onnotice: () => {} });

// A demo organization (#100): two knowledge bases, three bots and routes on one site
const KBS = {
  general: [
    ['what-we-do', 'What does Demo Co do?', 'Demo Co makes example widgets for testing the chat. See [our products](/products/a).', true, ['What do you do?', 'What kind of company are you?']],
    ['hours', 'When are you open?', 'Monday to Friday, 9:00 to 17:00 Pacific. Closed on weekends and public holidays.', true],
    ['location', 'Where are you?', 'Our shop is at 100 Example Street, Springfield. Parking is behind the building.', false, ['What is your address?', 'Where is your shop?']],
    ['contact', 'How do I contact Demo Co?', 'Email hello@demo.example or call 555-0100 during opening hours.', false, ['What is your phone number?', 'What is your email?']],
  ],
  support: [
    ['reset-password', 'How do I reset my password?', 'Use **Forgot password** on the sign-in page. The link lasts one hour.', true],
    ['billing', 'Where do I see my invoices?', 'Invoices are under Account, then Billing.', true],
  ],
  'product-a': [
    ['a-what', 'What is Product A?', 'Product A is the small widget, for teams up to 10.', true],
    ['a-price', 'How much is Product A?', 'Product A costs $10 per month.', true],
  ],
};
await sql.begin(async (tx) => {
  await tx`insert into chat_orgs (key, name) values ('demo', 'Demo Co') on conflict (key) do update set active = true`;
  await tx`insert into chat_sites (key, name, org, allowed_origins, visitor_key, lead_to)
    values ('demo', 'Demo site', 'demo', ${[ORIGIN]}, ${key}, null)
    on conflict (key) do update set org = 'demo', allowed_origins = excluded.allowed_origins, visitor_key = excluded.visitor_key, active = true`;
  const ids = {};
  for (const [kbKey, entries] of Object.entries(KBS)) {
    const [k] = await tx`insert into chat_kbs (org, key, name) values ('demo', ${kbKey}, ${kbKey}) on conflict (org, key) do update set hold = null returning id`;
    ids[kbKey] = k.id;
    await tx`delete from chat_kb_versions where kb = ${k.id}`;
    for (const version of ['draft', 'v1']) {
      await tx`insert into chat_kb_versions (kb, version, published_at, published_by, entries, synonyms)
        values (${k.id}, ${version}, ${version === 'draft' ? null : new Date()}, ${version === 'draft' ? null : 'chat:demo'}, ${entries.length},
          ${tx.json([{ term: 'price', synonyms: ['cost', 'costs', 'much'] }])})`;
      for (const [ek, q, a, featured, also = []] of entries) {
        await tx`insert into chat_kb_entries (kb, version, key, question, also, answer, featured) values (${k.id}, ${version}, ${ek}, ${q}, ${also}, ${a}, ${featured})`;
      }
    }
  }
  const bots = [
    ['general', 'Demo Co', 'Ask about Demo Co.', '#0f766e', [ids.general]],
    ['support', 'Support', 'Ask about your account or billing.', '#7c3aed', [ids.support, ids.general]],
    ['product-a', 'Product A', 'Ask about Product A.', '#c2410c', [ids['product-a'], ids.general]],
  ];
  const botIds = {};
  for (const [bk, name, greeting, color, kbs] of bots) {
    const [b] = await tx`insert into chat_bots (org, key, name, greeting, color, kbs) values ('demo', ${bk}, ${name}, ${greeting}, ${color}, ${kbs})
      on conflict (org, key) do update set name = excluded.name, greeting = excluded.greeting, color = excluded.color, kbs = excluded.kbs, active = true
      returning id`;
    botIds[bk] = b.id;
  }
  await tx`update chat_sites set default_bot = ${botIds.general} where key = 'demo'`;
  // DEMO_OWNER=you@example.com makes that account an owner of the demo organization (#102)
  const owner = (process.env.DEMO_OWNER || '').trim().toLowerCase();
  if (owner) {
    const [acct] = await tx`select id from accounts where lower(email) = ${owner} and deleted_at is null`;
    if (acct) {
      await tx`insert into chat_members (org, account_id, role, added_by) values ('demo', ${acct.id}, 'owner', 'chat:demo')
        on conflict (org, account_id) do update set role = 'owner'`;
      console.log(`${owner} owns the demo organization: http://localhost:3000/chat-admin/demo`);
    } else console.error(`No account for ${owner}; sign in once on the local site first.`);
  }
  await tx`delete from chat_routes where site = 'demo'`;
  await tx`insert into chat_routes (site, position, match, path, bot) values
    ('demo', 10, 'prefix', '/support', ${botIds.support}),
    ('demo', 20, 'prefix', '/products/a', ${botIds['product-a']})`;
});
await sql.end();

// A strict policy: no inline script or style, scripts and frames only from here and the chat
const CSP = [
  `default-src 'none'`,
  `script-src 'self' ${CHAT}`,
  `frame-src ${CHAT}`,
  `connect-src 'self'`,
  `style-src 'self'`,
  `img-src 'self'`,
  `base-uri 'none'`,
  `form-action 'none'`,
  `frame-ancestors 'none'`,
].join('; ');

// nosemgrep: javascript.lang.security.html-in-template-string only constants: the two local origins
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Chat module demo</title>
<link rel="stylesheet" href="/demo.css">
</head>
<body>
<main>
<h1>Demo Co</h1>
<p>This page is on ${ORIGIN}. The chat in the corner comes from ${CHAT} in an iframe, under this page's strict Content-Security-Policy.</p>
<nav><a href="/">Home</a> · <a href="/support">Support</a> · <a href="/products/a">Product A</a> · <button id="spa" type="button">Go to Support without reloading</button></nav>
<p id="where"></p>
<form><label>A form on this page <input name="x"></label></form>
</main>
<script src="/demo.js"></script>
<script src="${CHAT}/chat/embed.js" data-site="demo" async></script>
</body>
</html>`;

const css = `body{font-family:system-ui,sans-serif;margin:0;padding:24px;max-width:720px;line-height:1.5}button{padding:8px 12px;font:inherit}input{font:inherit;padding:6px}`;
const js = `function show() { document.getElementById('where').textContent = 'Page: ' + location.pathname + ' (Home: Demo Co bot, /support: Support, /products/a: Product A)'; }
show();
document.getElementById('spa').addEventListener('click', function () { history.pushState(null, '', '/support'); show(); });
window.addEventListener('popstate', show);`;

http
  .createServer(async (req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' });
      res.end(body);
    };
    if (['/', '/support', '/products/a'].includes(req.url)) return send(200, 'text/html; charset=utf-8', page);
    if (req.url === '/demo.js') return send(200, 'text/javascript; charset=utf-8', js);
    if (req.url === '/demo.css') return send(200, 'text/css; charset=utf-8', css);
    send(404, 'text/plain', 'Not found');
  })
  .listen(PORT, () => console.log(`Demo site: ${ORIGIN} (chat from ${CHAT}, site and organization "demo")`));
