# Emruz kits over MCP

emruz.com serves the Emruz kits (Claude skills from the `Emruz/emruz-kits` repo) as a remote MCP server, with emruz.com as the OAuth 2.1 authorization server. Issue #67.

## Endpoints

| Path | What |
|---|---|
| `/api/mcp` | MCP server: Streamable HTTP, stateless, JSON responses, read-only |
| `/.well-known/oauth-protected-resource` (and `/api/mcp` suffix) | Protected resource metadata (RFC 9728) |
| `/.well-known/oauth-authorization-server` | Authorization server metadata (RFC 8414) |
| `/api/oauth/register` | Dynamic client registration (RFC 7591), public clients only |
| `/oauth/authorize` | Sign-in and consent page |
| `/api/oauth/token` | Authorization code with PKCE S256, refresh with rotation |
| `/api/oauth/revoke` | Revocation (RFC 7009); revoking either token ends the grant |

Access tokens are EdDSA JWTs, 10 minutes, audience `/api/mcp`. Refresh tokens are opaque, 30 days, single use; a reused refresh token revokes the whole grant and sends an alert. Codes are single use and die after one failed attempt. Client ID Metadata Documents are not supported yet; Claude falls back to dynamic registration.

## Tools

`list_skills` (filters: `pack`, and `access` of `free` or `pro`, with `full` accepted as `pro`), `search_skills`, `get_skill`, `get_skill_file`, plus `resources/list` and `resources/read` for SKILL.md. Every call reads the account's entitlements, so a grant or revocation takes effect on the next call.

### Prerequisites (#152)

A manifest item may carry `requires`: the names of skills to run first, each an item in the same manifest (emruz-kits #85). A missing field means none. A list that is not an array, holds a bad name, or names a skill not in the manifest (or the skill itself) is dropped for that item and logged as a warning; the release is not rejected. `list_skills` and `search_skills` return `requires` per skill and show it in the text as "run first". `get_skill` ends with the prerequisites to load. When a prerequisite is paid and the account does not have it, the skill's upgrade message names that paid skill and its kit with a link (`structuredContent.upgrade.prerequisites`), and a readable skill ends with a note naming it, its kit and the Kit Pass. Free prerequisites are never named as an upgrade reason. Live after the batch ships (npm run ship).

## Access

- Free skills (`access: free` in the manifest): any signed-in account.
- Pro (paid) skills (`access: pro`; releases before emruz-kits #93 say `full`, which the site reads as `pro`): an entitlement in `kit_entitlements` for the skill's pack, or `all`. `through_ref` empty follows new releases; a tag holds the account at that release.
- Staff grant and revoke on `/admin/kits`. Accounts see their kits on `/account#kits` and disconnect apps on `/profile#apps` (#180).

## Content and releases

The site follows the newest published GitHub Release of `SKILLS_REPO` (drafts and pre-releases are ignored), checked every 10 minutes. Publishing a release makes it live; no deploy needed. Each release's `.tar.gz` is checked against its `SHA256SUMS` asset and its manifest validated (source `emruz-kits`, a `pack` on every skill). If the newest release fails, the site keeps serving the last good one and emails a `kits_release_invalid` alert. Archives are cached in Netlify Blobs (`kits-releases`) and `.data/kits` locally.

To hold the site at one release (for example to back out a bad release), choose it under Hold kits at release on `/admin/settings`; it applies within a minute, no redeploy. Clear it to follow releases again.

## Sales (#68)

`/kits` sells the Release, Founder, Marketing and Product Kits and the Emruz Kit Pass, every kit including packs added later (Product Kit added in #81, Kit Pass named in #139; the pack id stays `all`). Checkout needs a signed-in account, because the kit is used through that account's MCP sign-in.

| Plan | Stripe lookup key | Access |
|---|---|---|
| One-time | `kits_<pack>_once` | Held at the release current at checkout (`through_ref` = that tag) |
| Monthly, annual | `kits_<pack>_month`, `kits_<pack>_year` | Every release while the subscription lasts (`through_ref` empty) |
| Founder lifetime | `kits_all_lifetime` | Kit Pass only; every release, no end. A founder offer (#138): 152 places, until 21 December 2027, whichever comes first. Both are **Founder lifetimes** settings on `/admin/settings` |

Prices (#164, owner decisions in emruz-kits#101): every kit $79 once, $10 a month, $99 a year; the Kit Pass $199 once, $25 a month, $249 a year; the founder lifetime $699. There is no upgrade plan: a one-time purchase stays at the release bought, and anyone who wants new releases subscribes. A one-time owner of an older release can buy the kit again at the full price. There is no kit-to-bundle credit: subscribers switch kits or move to the Kit Pass in the Customer Portal, where Stripe prorates the change (`always_invoice`, so the difference is charged or credited at once) and the webhook moves the entitlement to the new pack; one-time kit owners pay the full Kit Pass price. The retired `kits_<pack>_upgrade` prices are archived in Stripe, and checkout only finds active prices. Every purchase has a 14-day money-back guarantee for satisfaction, shown on `/kits`, in the terms and beside the Stripe pay button.

The founder lifetime is for one person. Its terms (every kit including new packs, per person, best-effort support by email and website, at end of life holders keep what they have and support ends, no refund) are on `/kits`, in the terms and beside the Stripe pay button before payment. An account holding the lifetime can have at most **Kits lifetime connected apps** (`/admin/settings`, default 3) apps connected at once: grants not revoked and used within the refresh token lifetime (30 days). Past that, the consent page and the token endpoint refuse a new connection (logged as `app_limit_refused`) and point to `/profile#apps`, where the holder disconnects one. Live after the batch ships (npm run ship).

`<pack>` is `release`, `founder`, `marketing`, `product` or `all`. Prices are found by lookup key, so there are no price environment variables; the amounts shown on `/kits` live in `src/content/kits.ts` and must match Stripe. Each product has tax code `txcd_10103001` (SaaS, business use). Promotion codes are allowed except on the lifetime.

The Stripe webhook adds a `kit_entitlements` row (source `purchase`, with its kind and Stripe IDs) on `checkout.session.completed`, or on `checkout.session.async_payment_succeeded` for a delayed payment method. Add that event to the webhook destination (sandbox and live) next to the Motiv events. A subscription that Stripe ends (canceled, unpaid, incomplete_expired) revokes its row; past due keeps access while Stripe retries, and an unpaid subscription that is paid again gets its access back. Revoking a purchased subscription on `/admin/kits` cancels it in Stripe first. Kit entitlements can't be deleted with their account: merging accounts moves them (migration 023 makes the foreign key `on delete restrict`). A refund or lost dispute revokes the row it paid for and cancels its subscription. Subscribers open the Customer Portal from `/account#kits`. Plan switching in the portal (the default portal configuration, sandbox and live) lists the five kit products with their monthly and yearly prices, `default_allowed_updates` = `price`, quantity not adjustable, proration `always_invoice`. Motiv products aren't listed, so Motiv subscriptions get no switch option.

Create the prices in a sandbox (or live) with the Stripe CLI, one product per pack with metadata `product=kits`, `pack=<pack>`, and the lookup keys above. To change a price, create a new price on the same product with the same lookup key and `transfer_lookup_key=true`, then archive the old price (`active=false`); `kits.ts` and Stripe must change in the same ship. The Stripe product name is what Checkout and Stripe receipts show: the `all` product is named `Emruz Kit Pass` (#139), the others `Emruz <Pack> Kit`.

### Kit Pass price rule (#139)

The Kit Pass costs about 60% of the sum of the four pack prices for the same plan (`KIT_PASS_SHARE` in `src/content/kits.ts`, within 5 points). `tests/kits-pass.test.mts` fails when a price drifts outside that, so re-check the Kit Pass prices (in `src/content/kits.ts` and Stripe) whenever a pack is added or a pack price changes. The founder lifetime is outside the rule.

## Free Kit (#139)

The Free Kit is the free skills of every pack: 2 to 3 per pack, free with an Emruz account. Which skills are free comes only from `access.yml` in emruz-kits, through each release's manifest (`access: free`); the site never lists them by hand. `/kits` shows one Free Kit card and lists each pack's free skills on its card. Free Kit users get help from the docs and self-serve pages; email support is for paying customers (stated on `/kits` and in the terms).

When an account calls a paid skill it does not have (`get_skill`, `get_skill_file`), the server answers with an upgrade message, not an error: it names the skill's kit and the Kit Pass, links each (`/kits#kit-<pack>`, `/kits#bundle`), and says the Free Kit skills keep working. The reply carries `structuredContent.upgrade` with the same fields, and the call is logged as `content_denied`. `resources/read` of a paid skill still fails with -32002, with the same text.

## Environment

| Variable | Notes |
|---|---|
| `MCP_TOKEN_PRIVATE_KEY` | Ed25519 PKCS8 PEM, one line with literal `\n`. Secret, Functions scope. `openssl genpkey -algorithm ed25519` |
| `MCP_TOKEN_KID` | `m1`. Change it together with the key when rotating; existing access tokens then fail and clients refresh. |
| `SKILLS_REPO` | `Emruz/emruz-kits` |
| `SKILLS_TOKEN` | Fine-grained token, that repo only, Contents read-only, with an expiry. Secret. Renew before it expires. |

The release hold, the kits sales switch and the places and last day of the founder lifetime are site settings on `/admin/settings` (see `docs/site-settings.md`).

## Launch conditions (#71)

From the founder board review of the kits:

- `/kits` leads with the Free Kit card (#139) and a connect guide per app (#115). Then the four kits two by two with the Release Kit first and highlighted, each listing its free skills, then the Kit Pass card at full width, where the founder lifetime sits beside the one-time price while it is open, with places left, the last day and how many years of the annual plan it costs. Button names say the kit and plan. The page name comes from `KITS_NAME` in `src/content/kits.ts`.
- `/security#kits` (formerly `/kits/security`, which answers 308; #184) is the security and data statement for the MCP server, linked from `/kits`, the consent page and the privacy policy. The kits license is `/eula#kits`; see `docs/legal-pages.md`. Token lifetimes, the scope and rate limits on it are read from the code.
- Stripe Checkout asks what made the buyer buy now, in a required dropdown custom field `purchasetrigger` (#86; before that the question was on `/kits` and sent as metadata `trigger`, which the webhook still reads). Answers: `launch`, `customer_request`, `pricing_fundraise`, `incident`, `technical_decision`, `other`; Stripe values are the same without underscores. Stored in `kit_entitlements.purchase_trigger` (migration 024). Checkouts started before #71 have none.
- `/admin/kits` shows sales outside Emruz (emruz.com addresses, `ADMIN_EMAILS` and the emails under Left out are not counted; staff add and remove those on the page, stored in `kit_excluded_emails`, migration 025): paying accounts by kit and plan, free to paid (accounts that ever connected an MCP app vs those that pay), purchase triggers, founder lifetime sold, free-to-paid per free skill (#139: accounts whose first call of that skill came before any purchase, how many bought a kit later and how many bought that skill's kit or the Kit Pass; read from `mcp_audit` `content_read` entries and `kit_entitlements`, so it covers the year the audit log keeps), and the review against the kill lines: under 20 paying at 90 days after the launch date (set on `/admin/kits`, stored in `kit_settings`, migration 026), reprice or narrow; under 25 after two release cycles, stop new kit development. A release cycle is a calendar month after the launch month with a kits release (tags are `vYY.MM.N` since emruz-kits #116, `vYYYY.MM.N` before; a two-digit year is 20YY, #185).
- The results section on `/kits` stays hidden until `kitResults` in `src/content/kits.ts` has a published customer result, each with a link to where the customer published or approved it.

## Rate limits

Registration 10/hour per IP and 200/hour total. Authorize 30 per 10 minutes per IP. Token 60/hour per client and 120/hour per IP. MCP without a valid token 60/hour per IP (these never count toward the total); signed in 600/hour per account and 300/hour per client, checked before the 5,000/hour total. Over a limit: 429 with Retry-After. Edge rate limiting is a follow-up.

## Connecting

- claude.ai: Settings, Connectors, Add custom connector, URL `https://emruz.com/api/mcp`.
- Claude Code: `claude mcp add --transport http emruz-kits https://emruz.com/api/mcp`, then `/mcp` to sign in.

## Data

Migration 026 adds `kit_settings`, kits settings changed on `/admin/kits` (`launch_date`).

Migration 025 adds `kit_excluded_emails`, the addresses left out of the sales metrics.

Migration 024 adds `purchase_trigger` and `subscription_type` (`monthly` or `annual`, subscriptions only; kept up to date when Stripe switches the plan) to `kit_entitlements`.

Migration 022 adds `kind` and the Stripe checkout, payment intent, subscription and customer IDs to `kit_entitlements`.

Migration 021: `oauth_clients`, `oauth_grants`, `oauth_codes`, `oauth_refresh_tokens`, `kit_entitlements`, `mcp_audit`. The daily purge function deletes expired codes and refresh tokens, grants revoked over a year ago, and audit rows over a year old.
