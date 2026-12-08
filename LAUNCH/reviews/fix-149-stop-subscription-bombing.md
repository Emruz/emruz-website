# PR review: fix/149-stop-subscription-bombing

Commit: 44e43359410f404b481f63275791bb250f13127b
Base: db04130bb827d3bde45be9e53b0dc74b4a34e861
Date: 2026-12-08
Critical: 0
High: 0
Medium: 0
Low: 3

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- Batch v26.12.2: #131, #132, #136, #141, #133, #138, #129, #149, Dependabot #127 and #128.
- Files reviewed: 96, lines changed: +2,368/-448 (src, netlify, scripts; tests and docs read for intent).
- Skipped: package-lock.json, LAUNCH/.
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths. Isolated: yes, four separate agents at 64bdb50. Over 1,500 lines, so each lane covered the whole diff from its own angle rather than a split by file.
- Verification: done in the main session while fixing, not by a separate verifier agent. Each finding was read against the code before fixing or accepting.
- Fixes landed in 35ce0a2 (this commit). They were checked with the tests, type check and lint, not by a second lane run.
- After the first ship attempt, CodeQL flagged tests/site-content.test.mts:13 (incomplete escaping in a test regex). Fixed in the commit this record names: the changelog check now escapes every regex character. Test-only, no runtime change.
- Sensitive paths touched: auth (email sign-in, bot check, OAuth sign-in link), payments (Motiv lifetime checkout, founder places, Brain reservations and beta offer, kits lifetime), data deletion (purge of unconfirmed sign-ups, email_log, rate_limits; migration 045 adds a table only).

## Findings
Counts above are findings still open at 35ce0a2.

| ID | Sev | Title | Location | Status |
|---|---|---|---|---|
| edge-1 | High | Batch sends logged one insert per recipient, can time out launch emails | src/lib/server/email.ts | Fixed: one insert per chunk with unnest |
| edge-2 / logic-2 | High | Waiting list confirmation skipped as duplicate across products | src/lib/server/waitlist.ts, email.ts | Fixed: scope by product |
| logic-1 / sens-3 | High | Budget dropped chat mail (lead notices, invites) and security alerts | src/lib/server/email-core.ts | Fixed: chat and alert never held |
| edge-3 | Medium | Held mail described as waiting until tomorrow; it is dropped | settings-core.ts, admin/email | Fixed: wording says not sent |
| edge-4 / logic-3 / sens-2a | Medium | BotCheck mixed server time with browser clock: loop, hang or silent drop | src/components/BotCheck.tsx | Fixed: browser clock from arrival |
| edge-5 / sens-2b | Medium | Client failures submitted without an answer and got a fake success | src/components/BotCheck.tsx | Fixed: visible error, no submit |
| sens-1 | Medium | 5 requests locked a person out of email sign-in for 24 hours | src/app/auth/email/route.ts | Fixed: IP limit first, 5 an hour and 10 a day per address |
| edge-6 | Low | Double click reused one answer and raised a rate-limit alert | BotCheck.tsx, bot-check.ts | Fixed: in-flight flag, plain insert for one use |
| inj-1 | Low | email_log hash key fell back to a public constant in production | src/lib/server/email.ts | Fixed: throws in production like bot-check |
| sens-5 | Low | Purge counted from first sign-up, could delete a row just re-sent | newsletter.ts, waitlist.ts | Fixed: created_at refreshed for unconfirmed rows; one-time cleanup noted in CHANGELOG |
| logic-5 | Low | Beta launch claimed "sent" before a read that can fail | src/lib/server/launch/offer.ts | Fixed: read before the claim |
| sens-4 | Low | Motiv lifetime checkout sessions open 24 hours could oversell | src/app/api/motiv/checkout/route.ts | Partly fixed: expires after 31 minutes. Open: no place held during checkout (alert only) |
| logic-4 | Low | Brain webhook judges open/closed at checkout start, not only the last day | src/lib/server/launch/offer.ts:211 | Accepted: consistent with "judged when checkout started" (#138); #125 reviews Brain payments |
| sens-2c | Low | Honeypot autofill, shared NAT over 300 challenges an hour, or no JavaScript: no email sent | BotCheck.tsx, api/bot-check | Accepted: rare; SSO is the main sign-in path; the browser now shows an error on fetch failure |

### sens-4 (open part)
- Problem: places are counted when a lifetime checkout starts; parallel open sessions can pass the cap within 31 minutes.
- Evidence: route.ts checks `motivLifetimeOffer().open` before `checkout.sessions.create`; stripe.ts raises an over-cap alert after payment.
- Fix: hold a place per open session, or accept with the alert. Moved to #125.

## Checked, no finding
- src/lib/server/bot-check-core.ts: HMAC signature with timingSafeEqual, number bounded, expiry and minimum fill, parse capped at 1,000 characters.
- src/app/api/bot-check/route.ts: per-IP limit, no-store, issues signed challenges only.
- src/app/admin/email/page.tsx: requireAccount plus isAdmin; counts only, no addresses or hashes.
- src/app/auth/email/route.ts: same-origin check, safeNext on next, claim still needs a signed-in account, same answer on every path.
- src/app/signin/page.tsx, SignInOptions.tsx: method only toggles the form.
- netlify/functions/purge-deleted.mts: every delete filtered; rate_limits windows are all 1 day or less; no foreign keys to waitlist or newsletter_subscribers.
- netlify/database/migrations/045_email_log.sql: new table only, keyed hash, rollback safe.
- src/lib/csp.ts, src/proxy.ts: production CSP unchanged.
- src/lib/server/founder.ts, founder-core.ts: counts exclude grants, end of day in UTC, malformed day counts as ended.
- src/lib/server/launch/offer.ts:194-211: place count under FOR UPDATE.
- src/lib/server/kits/sales.ts, sales-core.ts: kits_lifetime_until key kept; over-cap alert kept.
- scripts/bump.sh, release-name.sh, ship.sh: quoted variables, no eval, 202612.1.0 moves to 26.12.2.

## Dropped
- None.

## Not reviewed
- Runtime behaviour in production (Netlify functions, Resend quota), Stripe dashboard settings.
- The fixes in 35ce0a2 by isolated lanes (tests, type check and lint only).
- The sign-in email form's native submit in a real browser outside the built-in browser pane (the pane cancels form posts; the server path was tested by script).
