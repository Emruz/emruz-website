# Chat module

The Questions chat, the knowledge base (emruz-kb versions and `/api/kb/v1`) and Ask Emruz are one module in `src/modules/chat` (#99). emruz.com is its first host. The module can move to another Next.js site, or serve other sites through an embed.

## Layout

| Path | What it is |
|------|------------|
| `index.ts` | Server entry point: route handlers, admin functions, types. Site code imports only this and `ui`. |
| `ui/index.ts` | `ChatWidget` and `ChatEmbedFrame`. |
| `host.ts` | The `ChatHost` interface, and the only file that imports the host adapter (`@chat-host`). |
| `handlers/` | `chat.ts` (`/api/chat`, event, lead, lead confirm), `kb.ts` (`/api/kb/v1`), `embed.ts` (`/chat/embed.js`). |
| `core.ts`, `kb-core.ts`, `embed-core.ts`, `digest.ts` | Pure logic the tests load directly. |
| `answers.ts`, `log.ts`, `leads.ts`, `pages.ts`, `admin.ts`, `kb-store.ts`, `kb-github.ts`, `kb-api.ts`, `sites.ts`, `tar.ts` | Database, GitHub and request code. |

`tests/chat-module.test.mts` fails when a module file imports anything but relative paths inside the module, `node:*`, `server-only`, `next/*`, `react`, `lucide-react`, `jose`, `postgres` or `@chat-host`, or reads an environment variable other than `KB_*` and `EMRUZ_BUILD_ID`.

The admin pages (`src/app/admin/faq`, `/admin/leads`, `/admin/ask`) stay in the site, since they use its header, sign-in and step-up. They call the module's admin functions through `@/modules/chat`.

## The host adapter

The host provides one default export that implements `ChatHost` (see `host.ts`), and points the `@chat-host` path in `tsconfig.json` at it. On emruz.com that is `src/lib/server/chat-host.ts`:

- `siteKey`, `siteName`, `siteUrl`, `isProd`
- `db()`: a `postgres` client on a database with migrations 031 to 036
- `rateLimit`, `audit`, `sendEmail`, `renderMarkdown` (sanitized), `signInHref`
- `visitor()`: account ID (null when signed out or viewing as someone) and audiences
- `hasImprovementConsent()`
- `settings()`: sales, support and contact addresses and the knowledge base hold
- `sitePageUrls()`: the public pages to index
- `appTokenMetadataUrl`, `verifyAppToken(token, scope)`, `accountEmail(id)`: Ask Emruz sign-in

A host's app routes re-export the handlers, for example `src/app/api/chat/route.ts`:

```ts
export { chatGet as GET, chatPost as POST } from '@/modules/chat';
```

Environment variables are unchanged: `KB_TOKEN`, `KB_SIGNING_KEY`, `KB_SIGNING_KID` and optional `KB_API_URL`, `KB_REPO` (see `kb-api.md`).

## Sites

Each site that uses the chat is a row in `chat_sites`:

| Column | Meaning |
|--------|---------|
| `key` | Lowercase, up to 40 characters. `emruz` is the host. |
| `name` | Shown in lead emails ("Confirm your request to Demo site"). |
| `allowed_origins` | Exact origins (`https://www.example.com`) whose pages may show the chat. Empty means the embed shows nothing. |
| `visitor_key` | Secret, 32 or more characters, for the site's visitor tokens. Null: all its visitors are public. |
| `lead_to` | Where that site's confirmed leads go. Null: the host's contact address. |
| `active` | False turns the site off. |

There is no admin page for sites yet. Add one with SQL:

```sql
insert into chat_sites (key, name, allowed_origins, visitor_key, lead_to)
values ('acme', 'Acme', '{https://www.acme.example}', '<random 32+ chars>', 'sales@acme.example');
```

Every chat log, lead, Ask Emruz question, knowledge base version and entry, indexed page and review mark has a `site` column (`emruz` for all rows before #99). All sites answer from the host's knowledge base for now; a knowledge base per site comes when a second site is onboarded.

## Embedding on another site

```html
<script src="https://emruz.com/chat/embed.js" data-site="acme" async></script>
```

The script adds one iframe, `https://emruz.com/chat/embed?site=acme`, in the bottom right corner, and resizes it when the chat opens (384 px wide, or full screen under 640 px) and closes. The site's CSP needs `script-src https://emruz.com` and `frame-src https://emruz.com`. The script uses no inline script, inline style or eval.

How it is protected:

- Only `/chat/embed` may be framed (`frame-ancestors *` there; `'none'` and `X-Frame-Options: DENY` everywhere else).
- The page in the iframe stays blank until the parent page sends a hello from an origin in `allowed_origins`, so it can't be framed on another site to trick people into clicking. It only posts its open state to that origin. Opened on its own, it says it runs inside another site's page.
- Chat requests come from the iframe, so they are same-origin with the chat host and carry `x-chat-site`. Unknown sites get 403.
- The iframe is a third-party context, so it sets no cookies and logs no browser ID. Embedded visitors are never Emruz accounts. Links in answers open on the host site in a new tab.

This replaces the "shadow DOM" in the issue: an iframe keeps the host site's styles and scripts out of the chat, and the chat's out of the host page, under any CSP.

### Visitor token

A signed-in visitor can be passed as `data-visitor="<token>"` on the script tag, or later with `window.EmruzChat.setVisitor(token)` (`null` to sign out). The token is a JWT signed by the site's server:

- `alg` HS256 with the site's `visitor_key`
- `aud` the site key, `iat` and `exp` set, at most a day old
- `audiences`: any of `customer`, `partner` (anything else is ignored; staff and admin are only ever the host's own)

A bad, expired or missing token means a public visitor.

## Search scoring

A question word matched only through a synonym row counts half (`SYNONYM_WEIGHT`), since a row is a topic rather than the same word. When none of the question's own words matched, confidence is capped at 0.45, below the 0.5 needed to answer, and the chat offers the close matches instead.

## Trying it locally

```sh
npm run local          # the site on http://localhost:3000
npm run chat:demo      # a demo site on http://localhost:4000
```

`chat:demo` adds or updates a `demo` site (allowed origin `http://localhost:4000`, a new visitor key each run) in the local database and serves a page with a strict CSP that embeds the chat. "Sign in as a customer" sends a visitor token signed by the demo server. It refuses to run against a database that isn't on localhost.
