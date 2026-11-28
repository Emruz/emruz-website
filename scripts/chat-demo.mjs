#!/usr/bin/env node
// Chat module demo (#99): another site on another origin that embeds the chat, under a strict CSP.
//
//   npm run local            (in one terminal: the site on http://localhost:3000)
//   npm run chat:demo        (in another: the demo site on http://localhost:4000)
//
// Adds or updates a 'demo' row in chat_sites (allowed origin http://localhost:4000, a new
// visitor key each run), then serves a plain page that loads /chat/embed.js. "Sign in as a
// customer" gets a visitor token from this server, the way a real site would sign one.
// Local only: it refuses to run unless DATABASE_URL points at localhost.
import http from 'node:http';
import crypto from 'node:crypto';
import postgres from 'postgres';
import { SignJWT } from 'jose';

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
await sql`insert into chat_sites (key, name, allowed_origins, visitor_key, lead_to)
  values ('demo', 'Demo site', ${[ORIGIN]}, ${key}, null)
  on conflict (key) do update set allowed_origins = excluded.allowed_origins, visitor_key = excluded.visitor_key, active = true`;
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
<h1>Another site</h1>
<p>This page is on ${ORIGIN}. The chat in the corner comes from ${CHAT} in an iframe, under this page's strict Content-Security-Policy.</p>
<p><button id="customer" type="button">Sign in as a customer</button> <button id="public" type="button">Sign out</button></p>
<p id="who">Visitor: public</p>
<form><label>A form on this page <input name="x"></label></form>
</main>
<script src="/demo.js"></script>
<script src="${CHAT}/chat/embed.js" data-site="demo" async></script>
</body>
</html>`;

const css = `body{font-family:system-ui,sans-serif;margin:0;padding:24px;max-width:720px;line-height:1.5}button{padding:8px 12px;font:inherit}input{font:inherit;padding:6px}`;
const js = `document.getElementById('customer').addEventListener('click', async function () {
  var r = await fetch('/token', { method: 'POST' });
  var t = (await r.json()).token;
  window.EmruzChat && window.EmruzChat.setVisitor(t);
  document.getElementById('who').textContent = 'Visitor: customer (token sent to the chat)';
});
document.getElementById('public').addEventListener('click', function () {
  window.EmruzChat && window.EmruzChat.setVisitor(null);
  document.getElementById('who').textContent = 'Visitor: public';
});`;

http
  .createServer(async (req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' });
      res.end(body);
    };
    if (req.method === 'POST' && req.url === '/token') {
      const token = await new SignJWT({ audiences: ['customer'] })
        .setProtectedHeader({ alg: 'HS256' })
        .setAudience('demo')
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(new TextEncoder().encode(key));
      return send(200, 'application/json', JSON.stringify({ token }));
    }
    if (req.url === '/') return send(200, 'text/html; charset=utf-8', page);
    if (req.url === '/demo.js') return send(200, 'text/javascript; charset=utf-8', js);
    if (req.url === '/demo.css') return send(200, 'text/css; charset=utf-8', css);
    send(404, 'text/plain', 'Not found');
  })
  .listen(PORT, () => console.log(`Demo site: ${ORIGIN} (chat from ${CHAT}, site key "demo")`));
