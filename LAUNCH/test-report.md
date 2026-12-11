# Test report, release mode, 2026-12-10 (Ship A, v26.12.4)

testing-kit in release mode, called by /launch-kit, on `feature/161-source-sans-3` (16 issues since v26.12.3). Components: web front end, API and serverless functions. The Motiv desktop app is a separate repo.

## Commands

| Check | Command | Result | Notes |
|---|---|---|---|
| Unit and route tests | `npm test` | Pass, 54 of 54 test files | Run in this session after the launch fixes |
| Type check | `npx tsc --noEmit -p .` | Pass | |
| Lint | `npx eslint .` | Pass | One unused import warning fixed (lifetime-holds.ts) |
| Dependency audit | `npm audit` | Pass, 0 | Owner's Mac, after cross-spawn 7.1.2 |
| Build | `npm run build` | NOT RUN | The session's shell can't build with the Mac's node_modules; `npm run ship` builds before push |
| Security scan | `scripts/security-scan.sh` | NOT RUN | semgrep and gitleaks only on the owner's Mac; owner runs it before ship |

## Tests added or changed in Ship A
Each issue added its own: brain-backup, chat-lead-spam, signin-return, email-change-approval, events-kind-index, fonts, kb-drafts-sync, kits-content (pro access), lifetime-holds, link-previews, menu-scroll, motiv-requirements, motiv-update-feed (including `?bundle=` and the flat response from the #166 comment), privacy-request-form, self-assessment-progress, subscription-bombing, launch. This run added: launch (waiting list update applies only on POST) and privacy-controls (email changes in the export).

## Manual checks (local dev server, Next.js 16.5.0, built-in browser)
- At 1280px and 375px: `/`, `/motiv`, `/motiv/security`, `/kits`, `/motiv/brain` (with `#backup`), `/privacy/request`: body font loads, no sideways scroll; only the chip rows, which scroll on purpose, run past the edge.
- `/admin/faq` signed in as admin, at the pane's width and 375px: renders, no drafts warning, the four Brain backup entries show as new.
- Update feed: bundle `deb`, unknown bundle and no bundle all answer 204 (no `latest.json` on the current release); bad target 400. Report 200; an extra `bundle` field is ignored.
- `/waitlist/update` with a bad signature: shows Save; pressing it shows "That link did not work".

## Still untested and why
- Migrations 046 to 049 on a copy of production: ran on the local database through `npm run local`; 048 also on Postgres 16 (#167). Production runs them on deploy.
- Stripe webhooks for #125 in test mode with the Stripe CLI: covered by unit tests with stand-ins, not replayed against Stripe in this run.
- Update feed 200 answer against a real release: needs Motiv v0.38.0's `latest.json`. Check after deploy.
- Link previews in iMessage, Slack and LinkedIn: after deploy (#130).
