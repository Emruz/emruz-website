# Chat module

The chat (emruz.com names it from emruz-brand), the knowledge base (emruz-kb versions and `/api/kb/v1`) and Ask Emruz are one module in `src/modules/chat` (#99). emruz.com is its first host. The module can move to another Next.js site, or serve other sites through an embed.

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
- `assistantName`: the name the host site's default bot shows instead of its stored one, or null (#101)
- `db()`: a `postgres` client on a database with migrations 031 to 036
- `rateLimit`, `audit`, `sendEmail` (`lowPriority` for the lead confirmation, which emruz.com holds once the day's email budget is reached), `renderMarkdown` (sanitized), `signInHref`
- `passesBotCheck(fields)`: the lead form's bot check (#160). The module's `ui/BotCheck.tsx` fetches its challenge from the host's `/api/bot-check`, so a host serves that route too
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

Every chat log, lead, Ask Emruz question, knowledge base version and entry, indexed page and review mark has a `site` column (`emruz` for all rows before #99). Which knowledge base answers is set by the site's organization and routes (below).

## Embedding on another site

```html
<script src="https://emruz.com/chat/embed.js" data-site="acme" async></script>
```

The script adds one iframe, `https://emruz.com/chat/embed?site=acme`, in the bottom right corner, and resizes it when the chat opens (384 px wide, or full screen under 640 px) and closes. The site's CSP needs `script-src https://emruz.com` and `frame-src https://emruz.com`. The script uses no inline script, inline style or eval.

How it is protected:

- Only `/chat/embed` may be framed (`frame-ancestors *` there; `'none'` and `X-Frame-Options: DENY` everywhere else).
- The page in the iframe stays blank until the parent page sends a hello from an origin in `allowed_origins`, so it can't be framed on another site to trick people into clicking. It only posts its open state to that origin. Opened on its own, it says it runs inside another site's page.
- Chat requests come from the iframe, so they are same-origin with the chat host and carry `x-chat-site`. Unknown sites get 403.
- The iframe is a third-party context, so it sets no cookies and logs no browser ID. Embedded visitors are never Emruz accounts. Links to pages in answers and actions open on the embedding site, in the same tab (the frame navigates the top page, which browsers allow after a click); links to other sites open in a new tab. Only the Privacy link opens on the chat host, since it keeps the chats.

This replaces the "shadow DOM" in the issue: an iframe keeps the host site's styles and scripts out of the chat, and the chat's out of the host page, under any CSP.

### Visitor token

A signed-in visitor can be passed as `data-visitor="<token>"` on the script tag, or later with `window.EmruzChat.setVisitor(token)` (`null` to sign out). The token is a JWT signed by the site's server:

- `alg` HS256 with the site's `visitor_key`
- `aud` the site key, `iat` and `exp` set, at most a day old
- `audiences`: any of `customer`, `partner` (anything else is ignored; staff and admin are only ever the host's own)

A bad, expired or missing token means a public visitor.

## Organizations, knowledge bases and bots

Since #100 the chat is multi-tenant:

- **Organization** (`chat_orgs`): a customer, or Emruz itself (`kind = 'host'`). Only the host keeps audiences, actions, visitor tokens, Ask Emruz and the signed app API; customers' visitors are public. A site belongs to one organization (`chat_sites.org`). Setting an organization inactive stops all its sites.
- **Knowledge base** (`chat_kbs`): `github` is emruz-kb (`kb_versions`, `kb_entries`, unchanged). Customers' are `db`: entries in `chat_kb_entries` under a `draft` version, published as `v1`, `v2`... (`chat_kb_versions`). `hold` serves an older version. The functions are in `kb-db.ts` (`saveDbEntry`, `removeDbEntry`, `saveDbSynonyms`, `publishDb`, `holdDb`); the customer admin pages come next.
- **Bot** (`chat_bots`): name, greeting, header color and its knowledge bases in order. The first knowledge base that answers wins; when none does, the chat offers close matches from all of them. emruz.com's bot is `questions`; as the host site's default bot it shows the host's `assistantName` from `@chat-host` instead of its stored name (#101, emruz-brand; see `docs/brand.md`).
- **Route** (`chat_routes`): per site, by position. `prefix` matches a path and everything under it (`/support` matches `/support/billing`, not `/supported`). `pattern` is a glob: `*` within one segment, `**` across segments. No match: the site's `default_bot`. A bot only answers on sites of its own organization.

The widget sends the page path with each request, and the embed script sends the framing page's path again when a single-page site navigates (checked every second and on back and forward). `data-bot="KEY"` on the script tag forces one of the site's bots on that page. When the bot changes while the chat is open, it says "You're now asking Support." Every log and lead records its organization, site, bot and the knowledge base and version that answered.

`npm run chat:demo` sets up a `demo` organization with three knowledge bases and three bots routed by path. Bots and versions are cached for 30 seconds, so a change shows within half a minute.

## Customer admin

Customers manage their own chat at `/chat-admin` (#102), signed in with an Emruz account. The account menu shows **Chat admin** to anyone who belongs to an organization.

- **Roles** (`chat_members`): owners manage everything, people included; editors manage knowledge bases, review and leads. An organization always keeps at least one owner.
- **Invitations** (`chat_invites`): an owner invites by email. The link works once, expires in 7 days and is accepted only by an account with that verified address. Only its hash is stored.
- **Knowledge bases:** entries (with other ways to ask), synonyms, try a question against live and draft, publish, and versions with roll back. A new draft starts as a copy of the version served now. Customer entries are public, with no actions.
- **Review:** questions from the last 30 days that got no answer, "Did you mean" or a low-confidence answer, and entries rated mostly not helpful. **Add this wording** files the visitor's question under the entry that answers it; **Answer this** starts a new entry; **Done** hides it (`chat_org_review_done`).
- **Leads:** confirmed leads from the organization's sites, and a CSV download (cells that would run as spreadsheet formulas are defused).
- **Digest:** each Monday, owners get their organization's week (the `chat-digest` function), skipped when there were no questions.

Every function in `org-admin.ts` takes an `OrgCtx`, which only `orgContext()` makes after checking membership; every query is scoped to that organization, and `tests/chat-org-admin.test.mts` checks it. Changes need a recent sign-in, and viewing the site as someone shows nothing. emruz.com's own admin (`/admin/faq`, `/admin/leads`) and digest cover only the `emruz` organization.

Settings (#103) are at `/chat-admin/<org>/settings`: owners change them, editors see them.

- **Sites:** key (in the snippet; shared by all organizations, so first come first served), name, allowed origins (exact https origins, http://localhost for testing, up to 10), where leads go, the site's own privacy page (the chat links to it instead of Emruz's), and on or off. Each site shows its snippet with a copy button.
- **Bots:** name, greeting, color, button text, and up to 5 of the organization's knowledge bases in order. A bot used by a route or as a site's default can't be turned off. Owners can add empty knowledge bases here.
- **Routes:** per site, rules in order (prefix or pattern) and the default bot, with a "Which bot answers on this path?" check that uses the chat's own matching.

Embedded, the chat loads its bot before it opens, so the button shows the bot's text and color, and the frame is sized to the button. Changes reach the chat within a minute (30-second caches).

To try the admin locally: `DEMO_OWNER=you@example.com npm run chat:demo`, then open `/chat-admin/demo`.

## Operator

Emruz admins see every organization at `/admin/chat` (#105): name and key, created date, status, sites, bots, knowledge base entries (live versions), members, and questions and confirmed leads in the last 30 days. Each organization's page shows its sites with allowed origins, bots, knowledge bases, members and open invitations, recent activity by its members, and its own history. Changes need a recent sign-in. The functions are in `operator.ts`; the pages read the audit records (`events`, `detail.org`) in the site.

- **Suspend and resume** set `chat_orgs.active`. While suspended, `getSite` doesn't know its sites, so the embed shows nothing and the chat API refuses them; its digest is skipped; invitations to it can't be accepted; and its members can still open `/chat-admin` but every change refuses (`writable(ctx)` in each change in `org-admin.ts` and `org-settings.ts`) and every page says why. The caches on the server that made the change are cleared at once, and other servers catch up within 30 seconds. emruz.com's own organization (`kind = 'host'`) can't be suspended.
- **New customer:** key, name and the first owner's email. It makes the organization and emails an owner invitation (7 days, as from Chat admin). The owner then adds sites and bots.
- **Audit:** `chat_org_created`, `chat_org_suspended` and `chat_org_resumed`, with the admin as actor, shown on the organization's page.


- **Rare words count more** (#100). Each question word is weighted by how many entries of the knowledge base (or indexed pages) contain it: a word in nearly every entry ("product" in a product's knowledge base, "Emruz" on emruz.com) counts little, and a word in none counts a lot, so leaving it unmatched costs the answer. Coverage is the weighted share of the question an entry matched.
- **Synonyms count half** (#99): a word matched only through a synonym row counts half, since a row is a topic rather than the same word.
- **A strict bar.** The bot answers outright only when at least 60% of the weighted question matched and at least one word matched as itself. The text rank only breaks ties; it never lifts a weak match over the line (confidence is capped at 0.45, under the 0.5 needed to answer).
- **Other ways to ask** (#100). An entry can list other phrasings ("Other ways to ask it" on the edit page, `also` in emruz-kb). They are searched like the question, and the closest phrasing settles ties, so one entry covers how people actually ask. When testing or Review questions turns up a wording the bot didn't get, add it there.
- **No guessing between near ties.** When the two best entries have about the same coverage and rank, the bot answers "Did you mean" with both.

So "how many products do you have" on the Product A bot gets "Did you mean" instead of the price. Anything the bot isn't sure of lands on the review page, where an admin adds an entry or synonym.

## Matching by meaning

The chat also matches questions by meaning (#104), with a small local model (`Xenova/all-MiniLM-L6-v2`, 8-bit, about 23 MB) run on the server's CPU by `@huggingface/transformers`. No outside service is called and the server never downloads a model at run time.

- **Model files.** `npm run model:fetch` downloads them into `models/` (not in git) and checks each against `models/model.lock.json` (in git). The build runs it first (`prebuild`): on Netlify a missing or changed file stops the build; elsewhere it only warns. `CHAT_MODEL_DIR` points somewhere else if needed. Without the files the chat falls back to words alone.
- **Fingerprints.** Each entry gets one per text: its question, each other wording, and question with answer. They are worked out the first time an entry is searched, stored in `vecs` (migration 041) and cleared when the entry changes. Publishing and new drafts copy them.
- **Deciding.** `decide()` in `meaning-core.ts`: the closest entry answers when it is close (`SEM.answer`, 0.62) and ahead of the next (`SEM.margin`), or somewhat close (`SEM.close`, 0.45) and well ahead (`SEM.closeMargin`, 0.12); when two are too close, word matching settles it between them, else "Did you mean". A word answer with weak meaning stands only if its entry is somewhat close in meaning (`SEM.floor`).
- **Tuning.** `npm run chat:eval` asks every question in `tests/fixtures/eval/*.json` both ways against a running local server and prints how often each puts the right entry first, rightly answers nothing, gives a wrong answer or misses. It fails when meaning gives more wrong answers than words. Add `--verbose` to see each question. It sends `x-chat-eval-mode`, which outside production skips the rate limit and the question log.
- **Results (Nov 2026).** Right entry first: emruz.com 40% words, 69% meaning; demo 46% and 75%. Wrong answers: 0% with meaning on both. About 2 ms per question, 0.3 s to load the model, about 75 MB added to the server function. When a question is missed, add the visitor's wording to the entry's other ways to ask.

## Trying it locally

```sh
npm run local          # the site on http://localhost:3000
npm run chat:demo      # a demo site on http://localhost:4000
```

`chat:demo` resets a `demo` organization and site (allowed origin `http://localhost:4000`) in the local database and serves pages with a strict CSP that embed the chat: `/` (Demo Co bot), `/support` (Support) and `/products/a` (Product A), plus a button that moves to `/support` without a reload. It refuses to run against a database that isn't on localhost.
