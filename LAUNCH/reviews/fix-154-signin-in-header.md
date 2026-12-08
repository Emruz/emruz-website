# PR review: fix/154-signin-in-header

Commit: 1fdcd00bb9d8449943d74fb78cafcc89b1a69988
Base: 0047f2f3ec985c4ca7ae8275c22d516b4fe98793
Date: 2026-12-08
Critical: 0
High: 0
Medium: 0
Low: 1

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- Files reviewed: 16, lines changed: +59/-53 (src, tests, docs).
- Skipped: package-lock.json (version bump only), LAUNCH/.
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths. Isolated: no. Small diff, all four lanes run in turn in one pass.
- Sensitive paths touched: auth (sign-in page options, header sign-in link, sign-in links in invite emails and the kits OAuth redirect). No payment or deletion code.

## Findings
| ID | Sev | Title | Location | Fix |
|---|---|---|---|---|
| sens-1 | Low | Invited people need a Google or Microsoft account for the invited address | src/lib/server/invites.ts, partners.ts, src/app/workbench/actions.ts | Accepted by the owner (2026-12-08): social sign-in only on preview and production for now |

### sens-1 Invited people need a social account
- Problem: invite emails (staff, partners, portal clients, self-assessment invites), the Motiv thanks page, the beta reservation page and the kits OAuth sign-in now link to the plain /signin, which shows only Google and Microsoft. Someone whose address has neither account can't sign in unless they create a Microsoft account for that address or are given /signin?method=email.
- Evidence: `${SITE_URL}/signin?next=/portal`; SignInOptions renders EmailForm only when `providers.length === 0 || emailOpen`.
- Fix: none now. If invited people get stuck, add method=email back to invite links only.
- Verifier: confirmed by reading; owner decision.

## Checked, no finding
- src/components/AccountMenu.tsx: Sign in for signed-out visitors uses signInHref(pathname), which goes through safeNext; loading placeholder restored.
- src/components/Header.tsx: mobile Sign in restored with signInHref; signed-in block unchanged.
- src/components/account/SignInOptions.tsx: no email form when providers exist and emailOpen is false; provider links unchanged.
- src/app/signin/page.tsx: emailOpen from a fixed literal compare on method and a fixed error list; no reflected input; `next` still from safeNext.
- src/app/auth/email/route.ts: unchanged; the bot check and limits from #149 still apply to anything posted, including the unlisted form.
- src/app/oauth/authorize/page.tsx: redirect still encodes the query and goes through /signin's safeNext.
- Email bodies in invites.ts, partners.ts, workbench/actions.ts: only the link query changed.

## Dropped
- None.

## Not reviewed
- Browser smoke check (the dev server was stopped); the header code is the same as before v26.12.2, and tests cover the wiring.
