# PR review: fix/120-mac-download-arch

Commit: 7bf754984d2792e872c988b7b18ec758a2e33a87
Base: 18b2586c11b8741a9cd0c6c0079def4d829a01e8
Date: 2026-12-04
Critical: 0
High: 0
Medium: 14
Low: 7

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- Batch: #112, #113, #114, #115, #116, #118, #120, with #121, #122, #123.
- Files reviewed: 294, lines changed: +8163/-2749 (without the lockfile and LAUNCH/)
- Skipped: package-lock.json, LAUNCH/, product/ panel notes, images. Most of #112 and #118 only changes CSS classes; lanes read those hunks only to confirm that.
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths. Isolated: yes (one agent per lane, then one verifier).
- Over 1,500 lines: lanes focused on server code, routes, actions, migrations and new client components rather than splitting files.
- Sensitive paths touched: auth (signed links, licence keys, check-in), payments (founder reservations, beta offer, Stripe webhook), data deletion (waiting lists, privacy export and erasure, migrations 042 to 044).

## Findings
| ID | Sev | Title | Location | Fix |
|---|---|---|---|---|
| inj-1 | Medium | Signed-out reservation by someone else's email replaces that founder's saved card | src/lib/server/launch/offer.ts:95, 153-160, 189 | Replace the card only when client_reference_id matches the reservation's account, or require sign-in to reserve |
| logic-1 | Medium | Release-day charge uses the current Stripe price, not the locked price_cents | offer.ts:353-378, 86 | Refuse when price.unit_amount differs from price_cents |
| logic-2 | Medium | Releasing an unpaid place ignores a failed void; a founder who just paid is released with no licence | offer.ts:431-437, 321 | Release only after the void succeeds; if the invoice is paid, call reservationPaid |
| logic-3 | Medium | Beta-offer payments by a delayed method are never upgraded | beta.ts:94-120; api/stripe/webhook/route.ts:48-51 | allowed_payment_method_types ['card'], or route async_payment_succeeded for beta_offer |
| logic-4 | Medium | Refund or lost dispute may not revoke a founder licence | webhook/route.ts:18-20; offer.ts:323-324 | Pass invoiceId to revokeLicences |
| logic-7 | Medium | Erasure keeps beta licences and devices; updates still email erased or opted-out people | src/lib/privacy/data.ts:121-141, 229-232; launch/updates.ts:33; privacy.ts | Delete beta licences on erase, export and erase devices, exclude opted-out from updates |
| edge-1 | Medium | Licence key lost if creating or emailing the licence fails after status is paid | offer.ts:318-330; licences.ts:44-59; beta.ts:60-69 | Retry when paid with no licence; log email failures for Send a new key |
| edge-2 | Medium | Launch announcement can fail while the admin is told it went out; founders charged without the 7-day notice | offer.ts:257-273; admin/launch/actions.ts:85-87 | Show sent X of Y; allow a resend while closing |
| edge-3 | Medium | One-shot launch sends claimed before sending; failures never retried; one throw stops the tick for later offers | offer.ts:411-484; waitlist.ts:144-151 | Record the count and clear the claim on shortfall; try/catch per offer |
| edge-4 | Medium | A reservation that keeps failing stays in charging and never reaches payment_due | offer.ts:414-427 | Attempts counter; move to payment_due with an admin-visible error |
| edge-5 | Medium | Launch tick may outrun the function timeout (about 7 remote calls per reservation, batch of 20) | offer.ts:402, 420-427 | Fetch the price once per offer; smaller batch or time budget |
| edge-6 | Medium | Cancelling a project detaches up to ~199 cards one at a time; a timeout can't be resumed | offer.ts:284-297 | Limited concurrency; mark rows done so a rerun finishes |
| edge-7 | Medium | Reservation confirmation email with the cancel link is lost if Resend fails | offer.ts:151-152, 171-186 | Catch email errors after commit, or resend on the duplicate path |
| edge-8 | Medium | Waitlist links never expire and act on GET; an old confirm link re-subscribes people who left or opted out | waitlist.ts:81-93; waitlist/leave/page.tsx:9; waitlist/confirm/page.tsx:23 | Don't clear left_at on confirm; make leave a POST button |
| inj-2 | Low | ?reserve=__proto__ or ?err=__proto__ shows the error page | motiv/brain/page.tsx:144; reserve/beta/page.tsx:44 | Object.hasOwn, as kits/page.tsx does |
| inj-3 | Low | Anyone can change a confirmed waiting-list entry's answers and beta application | waitlist.ts:50-61 | Leave confirmed rows unchanged until the confirm link is clicked |
| inj-4 | Low | Admin launch actions look up the product before the admin check | admin/launch/actions.ts:51-123 | Call admin() first |
| logic-5 | Low | Two paid beta-offer checkouts charge the tester twice | beta.ts:87-120 | Refuse or alert when the licence is already lifetime |
| logic-6 | Low | Offer closed mid-checkout sends the "places taken" email | offer.ts:162-168, 192-194 | Separate message for not_open |
| edge-11 | Low | Cancelling a reservation shows the error page if the email fails after the cancel succeeded | offer.ts:205-214 | Catch the email error |
| sens-7 | Low | cancelProject can race the charge run at charge time | offer.ts:277-284 | Conditional update on cancelled_at and charge_at |

Every finding was confirmed by the verifier. Merged duplicates: logic-1 with sens-2; logic-2 with sens-1 and edge-9; logic-3 with sens-6; logic-4 with edge-9; logic-5 with sens-6; logic-7 with sens-4; edge-1 with sens-3; edge-8 with sens-5. Severity changes: inj-2 Medium to Low (only the crafted request fails), edge-1 and edge-2 High to Medium (both need a Resend or database failure; edge-1 is recoverable with Send a new key when the licence row exists).

All findings are in the Motiv Brain launch code (#114) except inj-2 (#114 pages). None is in #115, #116, #118, #120 or the dependency updates.

## Checked, no finding
- api/stripe/webhook/route.ts:24-38: signature checked; events stored once; event removed on handler failure so Stripe retries.
- offer.ts:148-169: founder cap counted under a lock on the offer row; duplicate checkout session check inside the transaction.
- offer.ts:352-389: invoice reused with idempotency keys, so a retry can't double charge; 408-427: rows claimed with skip locked.
- offer.ts:318-347: paid and payment_due transitions gated by status.
- core.ts:216-231, links.ts: HMAC links bound to purpose, constant-time compare, secret of at least 32 characters; keys stored as SHA-256 hash and last 4.
- licences.ts:131-168: check-in by key hash, device seats under a row lock, signing key loaded first; core.ts:167-190 lease prefix signed.
- beta.ts:249-270: beta places capped under a lock; only confirmed applicants can be approved.
- api/launch/tick/route.ts: bearer secret compared in constant time, fails closed.
- api/launch/reserve and beta, api/brain/v1/checkin: same-origin, rate limits, product keys validated, no open redirect.
- admin/launch/actions.ts, csv/route.ts, page.tsx: admin and recent sign-in on writes; CSV neutralises formulas.
- All new SQL uses bound parameters; no sql.unsafe, no new dangerouslySetInnerHTML, no new NEXT_PUBLIC_ values.
- Migrations 042 to 044: new tables and columns only, so a rollback to the previous deploy is safe.
- offer.ts:92 allowed_payment_method_types: valid on Checkout Session create in stripe 23.2.0 (node_modules/stripe/esm/resources/Checkout/Sessions.d.ts:2164).
- #115 to #120: CopyField, ConnectGuide, WorksWith, SiteSearch, ErrorScreen, error and not-found pages, the Windows setting (display only), sign-in order, Mac download choices: no server input reaches a sink.
- .github/workflows/codeql.yml and the dependency updates: pins and versions match Dependabot #121, #122, #123.

## Dropped
- edge-10: Next 16.4.6's error.js docs (node_modules/next/dist/docs) name the prop `retry`, which the pages use.

## Not reviewed
- Runtime behaviour against Stripe and Resend (no test-mode runs), Netlify function timeouts, Stripe dashboard payment method settings.
- package-lock.json contents beyond the versions above.
