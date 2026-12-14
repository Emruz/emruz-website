# PR review: feature/186-products-overview

Commit: 9985f3b5b23ad4ef21eb05d94cff9b51ebb270a2
Base: 096850037c42bdd655896ab456ceb3ddf261df22
Date: 2026-12-14
Critical: 0
High: 0
Medium: 7
Low: 23

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- Branch total: Ship B v26.12.18 on main at 0968500: #139, #152, #164, #140, #177 with Dependabot #153, #178, #179, #180, #181, #182, #183, #101, #184, #186, the Ship B security review fixes, the #184 liability cap follow-up and the #101 brand test fix. 81030fe plus two fix commits from this review. 207 files, +6938/-1980 before the fixes.
- Skipped: package-lock.json, LAUNCH/, vendor/emruz-brand (submodule; brand JSON only). CHANGELOG.md, docs/, product/ and tests/ read for intent only.
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths, over 0968500..81030fe. Isolated: yes (four agents, then one verifier on the merged findings). Over 1,500 lines: each lane covered the whole diff, the sensitive lane only the 69 files touching auth, payments or deletion. The two fix commits after 81030fe (next.config.ts redirect source, two tests, a changelog line; kits portal sign-in path) were reviewed by the reviewer, not the lanes.
- Sensitive paths touched: auth (/api/me fields, /api/session/touch, idle sign-out, SessionGuard drafts, kits connected-app limit, /profile and /account actions moved from /account and /motiv/account, auth redirect targets), payments (Emruz Suite checkout and webhook, duplicate suite refund, renewal consent, kit prices and the removed upgrade plan, suite founder lifetime, portal return URLs), data deletion (none new; /profile/delete and /profile/export moved with their checks).
- Attribution: scripts/attribution_check.py not in this repo; checked by hand: all 46 commits authored and committed by Shahin Pirooz, no Co-Authored-By, Claude-Session or "Generated with" lines. Clean.
- Also run on this branch 2026-12-14: testing-kit (type check, lint, npm audit 0 with and without --omit=dev, npm test 68 files; next typegen can't run in the Linux shell, run on the Mac before ship), web-app-security build mode on #180 to #186 (no new finding beyond F12 below), smoke check on the local dev server at 1280 and 375 (signed out banner text without cookies on /, /motiv, /products; signed in /profile, /account, account menu, /motiv/account to /account, /admin/settings, /admin/launch, /admin/kits; no sideways scroll, no console errors from the site).
- Ship scan (semgrep, 2026-12-14) flagged src/lib/server/stripe.ts REVOKED_TEXT[category](name) as unsafe-dynamic-method: a false positive, since category is a RevokeCategory (fixed literals on the webhook and refund paths; the admin form checks isRevokeCategory at src/app/admin/motiv/actions.ts:57). Recorded as a nosemgrep exception with its reason in a comment-only commit (#140) after 6710cdc; reviewed by the reviewer, not the lanes.
- Findings of the feature-159-voiceprint-clips record (Ship A, 6 Medium, 14 Low) are not touched by this branch and are carried as open, not re-verified; all are counted above.

## Findings
| ID | Sev | Title | Location | Fix |
|---|---|---|---|---|
| F1 | Medium | /products link preview image caught by the /products/:path+ 308 | next.config.ts | Fixed in the last code commit (#186); not counted |
| F2 | Medium | Kits connected-app cap counts grants, not apps | src/lib/server/kits/store.ts:37-42 | Open: new issue (owner, 2026-12-14) |
| F3 | Low | Refunding a one-time kit purchase no longer ends upgrades bought on it | src/lib/server/kits/sales.ts:174-198 | Accepted (was rev-2): owner confirmed no upgrades were sold |
| F4 | Low | Upgrade-plan kit checkout opened before deploy and paid after fails the webhook | src/lib/server/kits/sales.ts:90 | Accepted (was rev-3): no upgrades sold; refund by hand |
| F5 | Low | One-suite-per-account webhook check races on concurrent webhooks | src/lib/server/stripe.ts:114-128 | Open: advisory lock per account around check and insert |
| F6 | Low | A portal plan switch to a suite price skips the sales switch and one-suite check | src/lib/server/stripe.ts:175-178 | Open: unreachable while the portal lists only kit products (docs/emruz-kits-mcp.md) |
| F7 | Low | Rolling back to the previous deploy drops suite checkouts paid during the rollback | src/lib/server/stripe.ts (previous deploy) | Open: turn off suite_sales_open before a rollback, replay events after |
| F8 | Low | Published insights older than the newest 100 return 404 to visitors | src/lib/server/public-data.ts:72-82 | Open: fall back to the published row on a miss |
| F9 | Low | Every Stripe webhook drops the sales and offers snapshots | src/app/api/stripe/webhook/route.ts:89 | Open: drop only on events that change places or sales |
| F10 | Low | /admin/kits free-skill conversion query scans mcp_audit | src/lib/server/kits/launch.ts:60-64 | Open: partial index or cache |
| F11 | Low | Launch job can overwrite a launch flag written during its run | src/lib/server/launch/tick.ts:35-44 | Open: daily check restores it; re-read before write |
| Ship A carried | Medium | rev-1, rev-2, rev-3, logic-A3, sens-P3, logic-B1 | see LAUNCH/reviews/feature-159-voiceprint-clips.md | Open |
| Ship A carried | Low | rev-4 and 13 carried Lows | see that record | Open |

Counts: F1 is fixed and not counted. Medium 7 = F2 and 6 carried from Ship A. Low 23 = F3 to F11 and 14 carried from Ship A. rev-1 of the fix-179 draft (drafts after a session ended) was fixed in 1ea2976.

### F1 /products link preview image redirected
- Problem: Next applies redirects before the filesystem. The #183 rule `/products/:path+` also matched `/products/opengraph-image` (new in #186), which answered 308 to `/services/managed-security/opengraph-image` and 404 (seen on the local dev server).
- Fix: source `/products/:path((?!opengraph-image|twitter-image)[^/]+)` to `/services/managed-security/:path`; tests/managed-security-paths.test.mts resolves both image paths to no redirect and still every old path to its 308; tests/products-overview.test.mts checks the rule. Checked on the dev server: the image answers 200 image/png, /products/xdr and /products/compare still 308.
- Verifier: confirmed Medium (src/app/services/managed-security/[family]/page.tsx:38 notFound()).

### F2 Kits connected-app cap counts grants
- Problem: appLimit counts every unrevoked oauth_grants row used in the last 30 days; createGrant inserts a row on every authorization and never revokes the same client's earlier grant. A kits or suite lifetime holder who reconnects one app 3 times is refused at consent and at the token endpoint until they disconnect old entries at /profile#apps.
- Fix: count distinct clients, or revoke the account's earlier grant for the same client_id in createGrant. Owner: new issue, ship as is (no paying customers yet).
- Verifier: confirmed Medium.

### F5 Duplicate suite race
- Problem: hasLiveSuite runs before a separate insert with no lock and no unique index (050 adds a plain partial index); two suite checkouts completed within seconds can both insert.
- Fix: pg_advisory_xact_lock(hashtext('suite:' || account)) around the check and insert. Suite sales are off.
- Verifier: confirmed Low.

### F6 Portal switch to a suite price
- Problem: onSubscriptionChanged sets edition from the price lookup key with no suite_sales_open or hasLiveSuite check.
- Fix: allow only suite to pro there, or check both before suite. Not reachable unless the portal configuration lists Motiv or suite prices.
- Verifier: severity changed to Low (docs/emruz-kits-mcp.md:55, portal lists kit products only).

### F7 to F11
- F7: the previous deploy's onCheckoutCompleted returns early for product other than motiv after the event is recorded, so a suite checkout paid during a rollback is never retried. Rollback runbook: turn off suite_sales_open first.
- F8: insights/[slug] reads only the 100-row snapshot for visitors; reachable past 100 published insights.
- F9: dropPublic(SALES, OFFERS) after every webhook event, including renewals; correct results, extra Postgres reads against #179's goal.
- F10: admin-only scan bounded by the 365-day purge.
- F11: narrow window; the daily check restores the flag before any charge.
- Verifier: all confirmed Low.

## Checked, no finding
- src/app/api/suite/checkout/route.ts: same-origin, sign-in, impersonation refused, rate limit, plan allow-list, price by lookup key with amount, currency and interval check, renewal consent, one suite per account, sales flag.
- src/lib/server/stripe.ts: suite lifetime refused at checkout; refundDuplicateSuite idempotent (cancel tolerant, refund idempotency key); retried webhook skips the duplicate check; coalesce keeps edition on an unknown price.
- src/lib/server/suite.ts, suite-core.ts, licensing.ts: account-scoped queries; grantSuiteLifetime idempotent on reservation_id; brain only for suite; revocations filter status.
- netlify/database/migrations/050_emruz_suite.sql: additive, defaults, closed offer row, rollback-compatible data.
- src/app/api/stripe/webhook/route.ts: signature and event dedup unchanged; snapshot drop after success only, never throws.
- src/lib/server/kits/store.ts, oauth-core.ts, src/app/api/oauth/consent/route.ts: cap checked at consent and token (but see F2); impersonation check kept.
- src/lib/server/kits/content-core.ts, protocol.ts: requires validated, bad lists dropped; locked content not returned.
- src/app/api/me/route.ts, src/app/api/session/touch/route.ts, src/lib/server/session.ts, session-core.ts, src/components/SessionGuard.tsx, src/lib/session-timers.ts: fields added only, same-origin, no-store, no polling, drafts per account, password and file fields excluded.
- src/lib/server/launch/flag.ts, tick-core.ts, tick.ts, offer.ts: unreadable flag runs the job, daily check, suite founder path.
- src/lib/server/snapshot.ts, public-data.ts, settings.ts: conditional save, generation guard, Blobs failure falls back; public pages in the diff read snapshots, not Postgres.
- src/app/profile/actions.ts, connections.ts, delete/, export/route.ts: moved from /account with sign-in, impersonation, step-up and rate-limit checks; unlinkIdentity now refuses during impersonation.
- src/app/account/actions.ts removeDevice, src/app/api/motiv/portal/route.ts, src/app/api/kits/portal/route.ts: account-scoped; fixed return URLs.
- src/app/auth/email/route.ts, auth/verify/confirm/route.ts, auth/callback/[provider]/route.ts, auth/email-change/page.tsx, admin/users/actions.ts, robots.ts: fixed same-site redirect targets only.
- next.config.ts: fixed destinations; legal 308s equal LEGACY_LEGAL_REDIRECTS; /motiv/account 307 to /account.
- src/lib/brand.ts, src/modules/chat (bots.ts, routing.ts, org-settings.ts, host.ts), src/lib/server/chat-host.ts: brand JSON at build time, no secrets, parameterized org-scoped SQL.
- scripts/brand-pin.sh, local.sh, ship.sh, .github/workflows/checks.yml, security.yml, .gitmodules: quoted variables, fixed repo, github.token only as GH_TOKEN, no untrusted expressions; submodule pinned to emruz-brand 561250a (v26.12.6), public URL.
- src/app/products/page.tsx, src/content/products.ts: statuses from settings and founder offers through snapshots.

## Dropped
- F12 (kits portal signed-out next still /motiv/account): not introduced by this diff (line unchanged from base) and worked through the /motiv/account redirect. Fixed anyway in the last code commit (#180), at the owner's request.
- F13 (subscription checkouts need the Stripe terms URL): Stripe setup, not code; already required by base reservation checkouts; terms URL set in live 2026-12-12 (batch plan).

## Not reviewed
- Behavior on Netlify (Blobs, after() in server actions, scheduled function, redirect order for metadata images) beyond the local dev server; check https://emruz.com/products/opengraph-image after deploy.
- Live Stripe portal configuration (F6) and Emruz Suite live prices (not created; suite sales off).
- next typegen and a production build (Linux shell has no SWC for linux/arm64); ship runs the checks on the Mac.
- The idle sign-out after the idle period was not watched end to end; tests/session-idle.test.mts covers it.
