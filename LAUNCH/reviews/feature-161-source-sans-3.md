# PR review: feature/161-source-sans-3

Commit: c0e082ed07a0536ea2fa2adcb680ef582264f2fd
Base: 369fd6a1cdfe312c2e554e24fcdb42425460ef13
Date: 2026-12-10
Critical: 0
High: 1
Medium: 10
Low: 15

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- Branch total: 174 files, +6,258/-742 over 39 commits. Reviewed: 109 files in src, netlify, .github and package.json, +3,394/-466.
- Skipped: package-lock.json, LAUNCH/, docs and product notes (docs/, product/, root planning .md files, CHANGELOG.md, AGENTS.md, DESIGN.md, README.md), binaries (fonts, PNGs), tests/ (agents could read them for intent; not reviewed as code).
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths. Isolated: yes. Over 1,500 lines, so files were split by area. Area A covered launch offer, payments, licensing, Motiv updates and the waiting list. Area B covered accounts, email change, privacy, bot check, chat module and UI. The logic, injection and edge lanes ran once per area, and sensitive paths ran as two agents (payments; auth and deletion). That makes 8 lane agents and 1 verifier agent.
- Some lane agents were refused Bash after their first calls. They read the files at head with Read and Grep (the tree is clean at c0e082e). Two of them (injection A, sensitive payments) could not read hunk diffs and judged what was new from `git diff --stat`.
- sens-A1 rests on reading the WHATWG URL spec. The one-line `node` check was not run (no approval in this session).
- Sensitive paths touched: auth (email change approval flow, sign-in return path, admin support email change, bot check on sign-in), payments (lifetime place holds, over-places refunds, Brain founder charges and beta checkout, Stripe webhook routing), data deletion (privacy export and erase of email_changes, waiting list leave, privacy request rows, migrations 046 to 049 are additive only).
- Attribution: not run. The attribution-check script is in emruz-kits, outside this repo, and the call was refused in this session. Run `python3 <emruz-kits>/skills/ip/attribution-check/attribution_check.py --base 369fd6a1cdfe312c2e554e24fcdb42425460ef13` before the PR.

## Findings
| ID | Sev | Title | Location | Fix |
|---|---|---|---|---|
| inj-A1 (edge-A1, sens-P1) | High | Anyone, signed out and unlimited, can hold every Motiv Pro lifetime place | src/app/api/motiv/checkout/route.ts:23-31 | Sign-in, rate limit, one open hold per account |
| sens-A1 | Medium | safeNext turns "/..//evil.example" into "//evil.example": open redirect on /signin | src/lib/signin-next.ts:10-13 | Reject a parsed pathname that starts with "//" |
| logic-A1 (edge-A2, sens-P2) | Medium | Over-places refund skipped for good if the first webhook attempt fails after the insert | src/lib/server/stripe.ts:102-118, src/lib/server/kits/sales.ts:112-129 | Run the hold and refund step on conflict too |
| logic-A2 (edge-A6, sens-P6) | Medium | Late payment kept when open holds already claim the last places | src/lib/server/lifetime-holds.ts:70 | For late, compare sold plus open holds |
| logic-A3 (edge-A5) | Medium | Waiting list change link broken by a second request; new link suppressed 7 days | src/lib/server/waitlist.ts:64, :92 | Keep pending_at when the email is suppressed |
| logic-A6 (edge-A4, sens-P5) | Medium | Founders marked as notified before the announcement is sent, then charged without notice | src/lib/server/launch/offer.ts:335-352, core.ts:283 | Time budget, or set notice_sent_at after send |
| edge-A3 (sens-P4) | Medium | Missing or changed founder price parks every due reservation in payment_due with no recovery | src/lib/server/launch/offer.ts:669-679, :574-576 | Check price before claiming rows |
| sens-P3 | Medium | Kits lifetime paid by a delayed method on time is judged late and can be refunded | src/app/api/kits/checkout/route.ts:59-79, src/lib/server/kits/sales.ts:92 | Card only for kits lifetime |
| logic-B1 (edge-B1) | Medium | Chat lead with a held or failed email blocks retries for 7 days and reports success | src/modules/chat/leads.ts:23-45, src/lib/server/chat-host.ts:47 | Delete the row on held or throw |
| edge-B2 | Medium | "Not you?" cancels only its own change; a newer pending change stays live | src/lib/server/email-changes.ts:219-232 | Cancel all pending changes on refusal |
| sens-A2 | Medium | Support email change leaves the old address able to sign in and keeps sessions | src/lib/server/email-changes.ts:200-213, accounts.ts:146-150 | Remove old email identity, delete sessions |
| logic-A4 | Low | Leave and rejoin within 7 days locks the member out | src/lib/server/waitlist.ts:109, :130 | Skip oncePerDays when left_at is set |
| logic-A5 | Low | Waiting list confirm links sent before deploy (no t) now invalid | src/lib/server/waitlist.ts:122 | Accept a no-t link during the transition |
| edge-A7 | Low | priceFor error aborts release, licence repair and beta emails for the tick | src/lib/server/launch/offer.ts:669 | Call only when rows are due, wrap it |
| sens-P7 | Low | On time judged by webhook processing time, not payment time | src/lib/server/lifetime-holds.ts:50-60 | Pass the payment or event time |
| sens-P8 | Low | Unique index in 046 fails if duplicate licences per reservation exist | netlify/database/migrations/046_launch_review.sql:31 | Check production for duplicates before deploy |
| inj-A2 | Low | Waiting list change email carries a stranger's free text to a member | src/lib/server/waitlist.ts:76-92 | Leave the free text out of the email |
| inj-A3 | Low | Version up to 53 chars passes validation, fails the 50-char column check, 500 | src/lib/server/motiv-updates-core.ts:18, migration 049 | Cap the pre-release tag or reject over 50 |
| inj-A4 | Low | One global cap lets anyone fill or block Motiv install counts | src/lib/server/motiv-updates.ts:12, 69, 78 | Count versions up to latest only; per-client limit |
| inj-B1 (logic-B5, sens-A3) | Low | Data export includes other accounts' email change rows | src/lib/privacy/data.ts:199-207 | Export by account; omit from_email for others |
| inj-B2 | Low | Erasure deletes other accounts' email change history | src/lib/privacy/data.ts:243 | Delete by account; redact on others |
| inj-B3 | Low | Support identity-check note copied into the events log | src/lib/server/email-changes.ts:257 | Log the change id only |
| logic-B2 (edge-B3) | Low | Email change marked done before applied; an error leaves it Done and unapplied | src/lib/server/email-changes.ts:191-204 | One transaction, or reset on error |
| logic-B3 | Low | Failed confirmation send still shows "waiting for confirmation" | src/lib/server/email-changes.ts:119-133 | Clear hash and expiry in the catch |
| logic-B4 | Low | Chat bot check DB write outside the handler's try: bare 500 | src/modules/chat/handlers/chat.ts:143 | Move inside the try |
| edge-B4 | Low | Admin user page query scans the events table | src/app/admin/users/[id]/page.tsx:40-43 | Index events (account_id, at desc) |

### inj-A1 Anyone can hold every Motiv Pro lifetime place
- Problem: POST /api/motiv/checkout with plan=lifetime needs no account and has no rate limit. Each call inserts a 9-minute lifetime_holds row and opens a Stripe Checkout session. A script sending (places - sold) requests every 9 minutes makes holdPlace return null for every real buyer (?lifetime=held). Kits allows 20 checkouts per account per hour, so a few accounts can do the same there. lifetime_holds is never purged.
- Evidence: route.ts:23 `const account = await currentAccount();` (optional), :28 `holdPlace('motiv', settings.founder.motiv.places, motivLifetimesSold)`; lifetime-holds.ts:29 `if (sold + held >= places) return null;`; api.ts:49 `if (!origin) return req.headers.get('sec-fetch-site') !== 'cross-site';`
- Fix: Require sign-in for a lifetime hold, rate limit per account and IP before holdPlace, and allow one open hold per account (store account_id and reuse it).
- Verifier: confirmed; all new in this diff.

### sens-A1 Open redirect through safeNext
- Problem: The "//" check runs on the raw value before new URL() resolves the path. "/..//evil.example", "/.//evil.example" and "/%2e%2e//evil.example" parse to pathname "//evil.example" with origin BASE, so safeNext returns "//evil.example". /signin redirects a signed-in visitor there, and the browser goes to https://evil.example. The OAuth and email paths call safeNext a second time and are safe. Before this diff the raw value stayed on the site.
- Evidence: signin-next.ts:10 `next.startsWith('//')` on input; :12-13 `return u.origin === BASE ? \`${u.pathname}${u.search}${u.hash}\` : fallback;`; signin/page.tsx:24 `redirect(next)`.
- Fix: Also require `!u.pathname.startsWith('//')`, and add the three inputs to tests/signin-return.test.mts.
- Verifier: severity changed High to Medium (open redirect, needs a signed-in victim, no auth bypass). Traced from the spec, not executed.

### logic-A1 Over-places refund never retried
- Problem: The purchase row is inserted before completeHold and refundIfOverPlaces. If either throws, the webhook deletes stripe_events and returns 500. Stripe's retry hits on-conflict-do-nothing and returns at "already handled", so a buyer past the places keeps the lifetime, the hold never completes and no welcome email goes out.
- Evidence: stripe.ts `if (!rows.length) return; // already handled` before `completeHold(session.id)`; same shape in kits/sales.ts; webhook/route.ts:80-85.
- Fix: For a lifetime plan, run completeHold and the refund on the conflict path too. The refund already has an idempotency key.
- Verifier: confirmed.

### logic-A2 Late payment ignores open holds
- Problem: refundIfOverPlaces keeps a late payment when sold <= places, without counting holds still open. expireHolds runs after the lock and only logs failures, so a late payer plus on-time holders can exceed places.
- Evidence: lifetime-holds.ts:70 `if (hold === 'held' || sold <= places) return false;`; :36 expireHolds `.catch(console.error)`.
- Fix: For 'late', refund when sold plus open holds (not completed, not released, expires_at > now()) exceeds places.
- Verifier: confirmed.

### logic-A3 Waiting list change link broken within 7 days
- Problem: Each change request from a confirmed member sets pending_at = now(). The email is limited by oncePerDays 7, and confirmWaitlistUpdate needs t == pending_at. A second request (or a stranger typing the address) answers 'replaced' on the first link, and no new link is sent.
- Evidence: waitlist.ts:64 `pending_at = case when ... then now()`; :92 `oncePerDays: CONFIRM_RESEND_DAYS, scope: \`${product.key}:update\``; :151 epoch match.
- Fix: Keep pending_at and the pending values when a resend would be suppressed, or drop oncePerDays for this email.
- Verifier: confirmed.

### logic-A6 Founders charged without the announcement
- Problem: sendAnnouncement claims rows by setting notice_sent_at before the batch is sent, and closeOffer and resendAnnouncement pass no time budget. If the action is cut off mid-batch, up to 100 founders stay marked as notified with no email and are charged NOTICE_DAYS later. notifyLaunch has the same pattern for the waiting list.
- Evidence: offer.ts:335-352 claim `update reservations set notice_sent_at = now()`; core.ts:283 sendInChunks with no `more`; waitlist.ts:233-241.
- Fix: Pass a time budget from closeOffer and resendAnnouncement, or claim with a separate column and set notice_sent_at after the send succeeds.
- Verifier: severity changed Low to Medium (charging without notice).

### edge-A3 Price problem strands reservations
- Problem: tickOffer claims due rows before checking the price. A missing, archived or changed founder price makes every row throw. After 3 attempts chargeFailed sets payment_due with no invoice. Release skips invoice_url null, and no admin action resets these rows.
- Evidence: offer.ts:669-679 claim after `priceFor`; :688 `if (!price) throw`; :574-576 payment_due; :705 `invoice_url is not null`.
- Fix: Check the price against founder_cents before claiming. On a mismatch, alert once and skip charging that offer this tick without counting attempts.
- Verifier: confirmed. sens-P4's paid-invoice sub-claim does not hold: reservationPaid accepts payment_due (offer.ts:492-493).

### sens-P3 Kits lifetime delayed payment refunded
- Problem: The kits lifetime checkout allows any payment method. A delayed method completes as unpaid and returns before completeHold, the hold lapses and the place can be sold again. On async success the payment completes late and can be refunded. Beta restricts to card; kits does not.
- Evidence: kits/checkout/route.ts:59-79 (no allowed_payment_method_types); sales.ts:92 `if (session.payment_status === 'unpaid') return;`.
- Fix: `allowed_payment_method_types: ['card']` on the kits lifetime checkout.
- Verifier: confirmed; depends on delayed methods being enabled in Stripe.

### logic-B1 Chat lead retries silently dropped
- Problem: fileLead inserts the lead, then sends a low-priority confirmation. The host drops the send decision. When the send is held or throws, the row stays, and the new 7-day repeat check answers every retry with ok while sending nothing.
- Evidence: leads.ts:23-25 repeat check, :34 insert, :38-45 sendEmail `{ lowPriority: true }`; chat-host.ts:47 `.then(() => undefined)`; handlers/chat.ts:152-153.
- Fix: Return the EmailDecision from the host and delete the row when the send is held or throws, as privacy.ts fileRequest does.
- Verifier: confirmed.

### edge-B2 "Not you?" leaves newer changes live
- Problem: refuseEmailChange updates only the row matching the cancel hash. A replaced change's link still works for 24 hours, so a newer pending change (possibly approved and waiting for confirmation) survives while the owner is told it was cancelled.
- Evidence: email-changes.ts:220-225 `where cancel_hash = ${sha256(token)}`; :232 returns 'cancelled'.
- Fix: On refusal, also cancel every pending change for the account (cancel_reason 'refused', hashes cleared).
- Verifier: confirmed.

### sens-A2 Support email change keeps the old mailbox's access
- Problem: A support change for a lost mailbox calls addEmail with makeDefault, which adds the new identity and updates accounts.email. The old email identity and existing sessions remain, so whoever holds the old mailbox can still sign in by email link.
- Evidence: accounts.ts:146-150; signInWithIdentity matches provider and subject (accounts.ts:25-35); email-changes.ts:205-212 only emails from_email.
- Fix: When a support-requested change confirms, delete the email identity for from_email and the account's sessions.
- Verifier: confirmed.

Low findings: see the table; each was confirmed by the verifier except inj-A2 and inj-B1, which it lowered from Medium (inj-A2: confirmed members only, behind the bot check and rate limits, once per 7 days; inj-B1: the leaked from_email belongs to the account that typed the subject's address).

## Checked, no finding
- src/app/api/stripe/webhook/route.ts:24-51: signature checked before DB access; events deduplicated; beta async_payment_succeeded routing; revokeLicencesForPayment by payment intent then invoice.
- src/app/api/kits/checkout/route.ts:19-84: sameOrigin, sign-in, impersonation block, 20 per hour; hold dropped when session create fails; price from the server.
- src/lib/server/lifetime-holds.ts:22-37, lifetime-holds-core.ts: advisory lock per offer, sold counted under it; closeNeeded arithmetic.
- src/lib/server/launch/beta.ts:95-165: account must match an active beta licence; repeat and over-places refunds have idempotency keys; card only.
- src/lib/server/launch/offer.ts: card replacement only by the signed-in owner; chargeReservation checks the locked price; cancelProject guarded by charge_at > now(); releaseHold voids or deletes before release; orphan licence job safe under the new unique index.
- src/lib/server/launch/licences.ts:45-116: on conflict do nothing with the partial unique index; revokeLicences null guards.
- src/lib/server/launch/core.ts:137-160, 229-244: signed links with t, constant-time compare, strict format.
- src/app/admin/launch/actions.ts:15-36: admin and recent sign-in checked before any lookup.
- src/lib/server/motiv-updates.ts, motiv-updates-core.ts, both update routes: fixed GitHub URLs, safeUrl, 200 KB cap, allow-lists, body capped at 2,000 chars, counting errors don't block the feed.
- netlify/database/migrations/046 to 049: additive only; backfills scoped by product.
- src/lib/server/email-changes.ts:69-277: parameterised queries; approve single-use and bound to the current default; remove never deletes the default or last identity; admin cancel scoped by account_id.
- src/app/auth/email-change/confirm/route.ts and page.tsx: POST only, same origin, per-IP limit, token capped at 200; result keys checked with Object.hasOwn.
- src/app/auth/verify/confirm/route.ts:34: old add_email and change_email tokens refused.
- src/app/account/actions.ts:18-149: impersonation blocked, recent sign-in, per-account limit, own identities only.
- src/app/admin/users/actions.ts, [id]/page.tsx: isAdmin, isUuid, recent sign-in, note of at least 10 chars.
- src/app/account/delete/actions.ts: step-up and confirm kept; 'busy' maps to the retry message.
- src/lib/server/privacy.ts:67-100: repeat check before the per-address limit; row removed when held or on throw.
- src/app/privacy/request/actions.ts: bot check errors caught; failures answered like success.
- src/lib/privacy/data.ts:115-193: waitlist pending columns and licence devices scoped to the subject.
- src/lib/server/waitlist.ts, waitlist/leave, confirm, update pages: signed and timed links; leave is POST only; redirect params encoded; CSV export neutralises formulas.
- src/lib/server/bot-check.ts: failure logging capped, never throws, stores reason and form only.
- src/modules/chat/kb-github.ts, kb-store.ts, admin.ts: drafts sync never forces; 422 handled as diverged; catchUpDrafts never throws.
- src/modules/chat/ui/BotCheck.tsx, ChatLeadForm.tsx: solve loop bounded; double submit guarded; same-origin fetches.
- src/app/workbench/self/*, src/content/self-assessment.ts: Progress only for records the viewer can see; the take page re-checks access.
- src/lib/server/og-image.tsx, src/lib/metadata.ts, opengraph-image routes, layout.tsx, Header, MenuPanel, AccountMenu: no untrusted input; listeners cleaned up.
- .github/workflows/checks.yml, security.yml: setup-node bumped, still pinned to a SHA. package.json: next and eslint-config-next 16.4.6 to 16.5.0.

## Dropped
- inj-A5 (admin "New key" doesn't check product): not introduced by this diff; replaceKey and its caller are unchanged from base. Admin only.
- sens-P4 paid-invoice sub-claim: reservationPaid accepts payment_due (offer.ts:492-493), so invoice.paid recovers it. The rest merged into edge-A3.

## Not reviewed
- Attribution check (refused in this session; see Scope).
- Runtime behaviour: no app run, no tests run by this review, sens-A1 not executed.
- Stripe account settings (enabled payment methods, prices), edge or WAF rate limits, function timeouts, production data (duplicate licences for sens-P8).
- package-lock.json, tests/, docs, LAUNCH/, binaries (fonts, PNG metadata).
- src/lib/server/kits/protocol.ts, src/content/*.ts, admin/launch/page.tsx and admin/settings/page.tsx were skimmed only by the injection A lane; other lanes covered them.
