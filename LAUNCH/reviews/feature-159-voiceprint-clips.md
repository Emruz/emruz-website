# PR review: feature/159-voiceprint-clips

Commit: 27a2c11bf537adef0436ddc660b9b32094f3e6d3
Base: 369fd6a1cdfe312c2e554e24fcdb42425460ef13
Date: 2026-12-10
Critical: 0
High: 0
Medium: 6
Low: 14

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- Branch total: Ship A v26.12.4, 46 commits on 369fd6a. The batch up to c0e082e was reviewed in LAUNCH/reviews/feature-161-source-sans-3.md (8 lane agents and a verifier). This review covers what changed since c0e082e: ee3a85d (review fixes, 13 files in src) and 80836ea (#159, /motiv/privacy), +153/-41 with tests. 2396def (version), 768f2ab and the #159 changelog line are text only.
- Skipped: CHANGELOG.md, docs/, LAUNCH/, package-lock.json. tests/ read for intent only.
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths. Isolated: no. One reviewer ran the four lanes in turn over the delta; no separate verifier. Each finding below was checked against the code at head.
- Sensitive paths touched: auth (safeNext, support email change, "Not you?"), payments (lifetime hold limits, over-places refund, retried lifetime webhook, founder price check before charges), data deletion (identities and sessions removed on a support change).
- Attribution: clean (attribution_check.py --base 369fd6a: 44 commits, 715 files, 0 findings).
- Findings of the feature-161 record that ee3a85d does not touch are carried below as open, not re-verified.

## Findings
| ID | Sev | Title | Location | Fix |
|---|---|---|---|---|
| rev-1 | Medium | Retried Motiv lifetime webhook emails a subscription ID that was never stored | src/lib/server/stripe.ts:101-118 | On conflict, read subscription_id by stripe_checkout_session and email that |
| rev-2 | Medium | Signed-out Motiv lifetime holds are limited only per IP (residual of inj-A1) | src/app/api/motiv/checkout/route.ts:32-35 | Require sign-in for a lifetime hold, or one open hold per account |
| rev-3 | Medium | Support email change keeps Google and Microsoft sign-ins on the lost address (residual of sens-A2) | src/lib/server/email-changes.ts:205-211 | Also remove OAuth identities whose email is from_email, or list them for the admin to remove |
| logic-A3 | Medium | Waiting list change link broken by a second request (carried) | src/lib/server/waitlist.ts | See feature-161 record |
| sens-P3 | Medium | Kits lifetime paid by a delayed method judged late (carried) | src/lib/server/kits/sales.ts | See feature-161 record |
| logic-B1 | Medium | Chat lead with a held or failed email blocks retries (carried) | src/modules/chat/leads.ts | See feature-161 record |
| rev-4 | Low | Two announcement runs at once can send a founder the announcement twice | src/lib/server/launch/offer.ts:335-344 | Claim with a run token, or reclaim 'infinity' rows only after a time |
| logic-A4, logic-A5, sens-P7, sens-P8, inj-A2, inj-A3, inj-A4, inj-B1, inj-B2, logic-B2, logic-B3, logic-B4, edge-B4 | Low | 13 Low findings carried from the feature-161 record, not re-verified | see that record | see that record |

### rev-1 Retried lifetime webhook emails an unknown subscription ID
- Problem: ee3a85d lets a retried lifetime checkout webhook continue past the insert so the hold and refund step runs. subscriptionId is generated fresh on every call, and on the retry the insert hits the conflict and stores nothing, so welcomeEmail sends the new, never-stored ID. The buyer's Pro key doesn't activate. Reached when the first attempt failed after the insert (completeHold or the refund threw) and Stripe retried.
- Evidence: stripe.ts:101 `const subscriptionId = newSubscriptionId();`; :109 `if (!rows.length && plan !== 'lifetime') return;`; :117 `await welcomeEmail(email, subscriptionId, plan);`; motiv-emails.ts:67 `motivProEmail(subscriptionId, intro)`.
- Fix: When rows is empty, `select subscription_id from subscriptions where stripe_checkout_session = ${session.id}` and use it; add a retry case to tests/lifetime-holds.test.mts or launch-review.
- Verifier: checked at head by the reviewer. Kits (sales.ts) is not affected; its email doesn't carry a new ID.

### rev-2 Signed-out lifetime holds limited per IP only
- Problem: POST /api/motiv/checkout still takes a lifetime hold without sign-in. The new limit is 3 an hour per IP (and per account when signed in), so one IP keeps about one place held. A script rotating a few hundred addresses can still hold every place.
- Evidence: route.ts:32 `rateLimit(\`lifetime-hold:ip:${clientIp(req)}\`, LIFETIME_HOLDS_PER_HOUR, 3600)`; account check only when `account` is set.
- Fix: Require sign-in for plan=lifetime (kits already does) and allow one open hold per account.
- Verifier: checked at head by the reviewer. Lowered from High: an attacker now needs many addresses.

### rev-3 OAuth sign-ins on the lost address stay
- Problem: A support change for a lost mailbox deletes only the provider 'email' identity for from_email and every session. A Google or Microsoft identity created with that address stays, so whoever now controls that Google or Microsoft account can still sign in.
- Evidence: email-changes.ts:207 `delete from identities where account_id = ${c.account_id} and provider = 'email' and lower(email) = ${c.from_email}`; accounts.ts:67 inserts OAuth identities with the address in `email`.
- Fix: Delete identities for from_email of every provider on a support change, or show them on the Support page with a remove action.
- Verifier: checked at head by the reviewer.

### rev-4 Overlapping announcement runs
- Problem: claim now reselects rows marked 'infinity', which also matches rows another run has claimed and is still sending. Two admin runs at once (Announce and Resend, or a double submit) can mail the same founders twice. No charge effect.
- Evidence: offer.ts:337 `and (notice_sent_at is null or notice_sent_at = 'infinity')`; callers actions.ts:96 and offer.ts:380, 393.
- Fix: Store a claim time and reclaim 'infinity' rows only when it is older than a few minutes.
- Verifier: checked at head by the reviewer.

## Checked, no finding
- src/lib/signin-next.ts:13: dot-segment paths resolving to "//host" now fall back; tests cover three inputs.
- src/lib/server/lifetime-holds.ts:70-77: open holds counted by offer; the late payer's own hold is completed first, so it is not counted.
- src/lib/server/launch/offer.ts:674-684: charges pause when the price is missing, failing or not founder_cents; alert at most daily; 'infinity' rows are never due (:690).
- src/lib/server/email-changes.ts:236: 'refused' is allowed by the cancel_reason check in migration 047.
- src/app/admin/launch/page.tsx:252: 'infinity' shows as "No announcement yet".
- src/app/api/kits/checkout/route.ts:57: lifetime holds need an account, limited 3 an hour.
- src/app/motiv/privacy/page.tsx: static text, no input or markup from data; matches Motiv PRIVACY_POLICY.md on feature/94-voice-sample-clips.

## Dropped
- none

## Not reviewed
- Code before c0e082e beyond the feature-161 record.
- Runtime behavior on Netlify and Stripe; the retried-webhook path was traced, not run.
- Motiv PRIVACY_POLICY.md at a v0.38.0 tag: the tag doesn't exist yet; compared with the local branch.
