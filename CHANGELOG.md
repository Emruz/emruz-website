# Changelog

What changed in each release of emruz.com, newest first.

Releases are numbered vYYYYMM.#: the year and month, then the release number in that month. The first release of a month is .1. `npm run bump` sets the next number in package.json (stored as YYYYMM.#.0 because npm needs three parts). Before `npm run ship`, add a `## vYYYYMM.#` section here for that number; ship stops if it is missing.

## v202611.14

- Questions chat (#93): a Questions button on every page, signed-in areas included, answers from the knowledge base and the text of the sitemap pages with Postgres full-text search and a synonyms list. No AI model, no new service and no third-party domain. Short answers, each linking its source page, with related questions; the bot only answers from entries the visitor may see (public, customer, partner, staff, admin). Page text is indexed from the site itself after each deploy and weekly. The button tucks away while you fill in a form or when it would cover a form's button, and sits above the cookie banner. Migration 031.
- Chat logs (#94): each question, its answer and confidence, helpful ratings, clicks and accepted actions are logged. Linked to the account when signed in and to a random browser ID (`emruz_chat` cookie) only with improvement consent; otherwise unlinked. A one-line notice in the chat says chats are saved. Logs are included in privacy exports and deletions and purged after 13 months. Privacy policy updated. Migration 032.
- Chat actions (#95): an entry can offer to take you to a page, start the self-assessment, open Motiv or kits pricing, open your subscriptions (sign in first when signed out) or request a call. Nothing happens until you say yes; offers and acceptances are logged.
- Chat leads (#96): leave your details or request a call (preferred days and times in your time zone) from the chat. Confirmed by an emailed link, then sent by topic to the new **Sales leads to** or **Support requests to** addresses on `/admin/settings` (defaults sales@emruz.com and support@emruz.com). Honeypot and per-IP, per-email and per-visitor rate limits, no CAPTCHA. Listed at `/admin/leads`; kept 13 months, unconfirmed ones 7 days. Migration 033.
- Knowledge base admin (#97): `/admin/faq` to add, edit and remove entries and synonyms, try a question against the live version and the draft side by side, and export or import Markdown. Review page for unanswered, low-confidence and low-rated questions per version, with what the live version and the draft answer now, and "Answer this". Weekly digest email (new **Chat digest to** setting). Chat requests over 16 KB are refused. Migration 034.
- Knowledge base API and Ask Emruz (#98): one knowledge base, Emruz/emruz-kb, for the chat, Motiv and Motiv Brain. Admin edits save to its `drafts` branch; **Publish version** merges, tags `vYYYY.M.N`, creates the release and stores a signed version (Ed25519, key `kb-202611`). The chat answers from the newest version, and **Hold the knowledge base at release** on `/admin/settings` rolls back without a deploy. New public API at `/api/kb/v1`: versions, signed bundles and change sets (public entries only), keys and search. Ask Emruz (`POST /api/kb/v1/ask`): a question the user approved, signed in with an Emruz OAuth token with the new `support:ask` scope (or the website session), rate limited, emailed to support, listed at `/admin/ask`, kept 13 months. `support:ask` tokens cannot read the kits. The website no longer keeps its own copy of the content. New environment variables `KB_TOKEN`, `KB_SIGNING_KEY` and `KB_SIGNING_KID`; see `docs/kb-api.md`. Migration 035.
- Chat module (#99): the chat, knowledge base and Ask Emruz code is one portable module in `src/modules/chat`, reaching emruz.com only through a host adapter (`src/lib/server/chat-host.ts`, wired with the `@chat-host` path); a test keeps it that way. App routes are the module's handlers, with no change to `/api/chat` or the `/api/kb/v1` formats. Other sites can embed the chat with one script, `<script src="https://emruz.com/chat/embed.js" data-site="KEY">`: an iframe that stays blank until the framing page's origin is on that site's allowed list, with an optional visitor token (HS256, customer and partner only) the site signs. Only `/chat/embed` may be framed. Every chat row now carries a site key (`emruz` for existing rows). Search counts a word matched only through a synonym at half, and never answers outright when none of the question's own words matched, so "do you support hipaa" no longer gets a confident wrong answer. **Publish version** shows its result next to the button. `npm run chat:demo` serves a demo site on another origin under a strict CSP. See `docs/chat-module.md`. Migration 036.

## v202611.13

- Sign in returns to the current page (#78): the Sign in links in the account menu and the mobile menu bring you back to the page you were on, home included, instead of your account page. Sign-in with no return page given lands on the home page. Email links, Google and Microsoft sign-in and sign in again all return to it.
- Kits page (#91): the banner offers two ways in, start free with the testing kit or All kits with the founding lifetime offer. The four kits follow two by two with the Release Kit first and highlighted, then All kits at full width.

## v202611.12

- Site settings (#83): the Motiv Pro monthly, annual and lifetime prices may be separate Stripe products. The check that all three were for one product blocked every save on `/admin/settings`. Each price is still checked: it exists in this Stripe account, is active, is in USD, is not a kits price, and fits its plan.
- Kits buy form (#85): "What made you buy now?" adds "A big technical or architecture decision" (`technical_decision`), so Product Kit buyers have a fitting answer. It is counted under purchase triggers on `/admin/kits`. No migration.
- Kits checkout (#86): "What made you buy now?" moves from `/kits` to a required dropdown on the Stripe Checkout page, so Buy and Subscribe go straight to checkout without jumping back to the question. Purchases started before this keep their answer.
- Admin menu (#88): links to Site settings (`/admin/settings`), which was only reachable from a button on `/admin/motiv`.
- Motiv prices (#87): Motiv Pro checkout finds its Stripe prices by lookup key (`motiv_monthly`, `motiv_annual`, `motiv_lifetime`), like the kits, in whichever Stripe account the site uses. The three price settings are gone from `/admin/settings`; `/admin/motiv` health reports a missing key or a price that doesn't fit its plan. Remove `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL` and `STRIPE_PRICE_LIFETIME` from Netlify after this ships.
- Save bar (#89): `/admin/settings` has one blue Save changes button at the top of the form, kept in view under the header while scrolling. New `SaveBar` component for forms with several fields; `AGENTS.md` makes it the convention.

## v202611.11

- Product Kit (#81): `/kits` sells the Product Kit as an add-on after the Founder and Marketing Kits (sourced research, an architecture panel with recorded dissent, ADRs and a launch-readiness scorecard), at $49 one time, $19 upgrade, $6 per month or $59 per year, with Stripe lookup keys `kits_product_<plan>`. The all-kits bundle now covers the Release, Founder, Marketing and Product Kits at the same prices. `/kits` is restyled like the Motiv page: an overview band with the pack logos, each kit's logo on its card, the add-ons in three columns, the bundle at full width, and How it works says how many Release Kit skills are free. Logos come from emruz-kits `assets/packs` and are served from `public/kits`.

## v202611.10

- Privacy controls (#77): a cookie banner on first visit (Necessary always on, Improvement off by default) with the choice in a necessary first-party cookie, Cookie settings in the footer to change it, and Global Privacy Control honored as an opt-out; server code checks consent with `hasImprovementConsent()`. Your profile adds Download my data (JSON) and Request account deletion, both behind a recent sign-in. New public request form at `/privacy/request` (access, correct, delete, opt out). Requests are confirmed by an email link and queued at `/admin/privacy`, with due dates (30 days, 45 for California), where an admin approves or declines each one; nothing is deleted automatically. Approving a deletion removes the person's data and keeps Stripe and kit purchase records on an emptied account. The requester is emailed when the request is closed. Activity logs are deleted after 13 months, privacy requests two years after closing. The privacy policy adds the cookie table, chat logs, retention and how to make a request. Migration 030.
- Review follow-ups (#76): `/admin/settings` shows the value in effect for each setting and where it comes from, fills the form with a Netlify value still in effect, and saves Default or an empty field as an explicit clear while the old Netlify variable is set, so clearing works as shown. If the settings can't be read, the last values are kept and the read is retried after 5 seconds; a new server instance that can't read them keeps the last good kits release. A settings read that started before a save no longer puts old values back. Motiv price IDs must be in USD, not a kits price, and all for one product. Staff revoking a kit subscription no longer restores a kit Stripe already cancelled, and the undo only touches that revocation; refund and dispute revocations re-check the row. Listing release tags no longer pushes the served release out of memory, and `/admin/kits` lists them once. Self-assessments in the old format are left out, and an old-format draft is replaced. Starting an engagement from a self-assessment checks the assessor may see it. Deleting evidence or unlinking an ERL item reopens the requests it answered when nothing else answers them, but never requests marked received by hand. Staff links are saved in one transaction. The request picker drops requests answered since, the staff portal preview no longer ticks open requests, ERL requests and the staff-hours estimate count the same confirmed ratings, request evidence counts run once per engagement, and the report's assessment team list no longer depends on unique names.

## v202611.9

- CSF self-assessment (#72): the self-assessment is rebuilt on NIST CSF 2.0, with one question set per CSF Category, Essential, Standard and Advanced target profiles from the scoping answers, scores by Category and Function, and recommendations from the gaps. A completed self-assessment pre-fills every Subcategory of a full CSF workbench engagement for the assessor to confirm. CIS Controls are removed from the assessment, site copy and docs; migration 028 deletes the old CIS-based test assessments. The Category table scrolls inside its card at 375px.
- Obligation views (#73): self and full CSF 2.0 reports add HIPAA Security Rule (with HHS 405(d) HICP references), NIST SP 800-171 (Rev. 2 requirement text, status, estimated SPRS score and a POA&M starter CSV, Rev. 3 alongside), ISO/IEC 27001:2022 Annex A by control number, SOC 2 Trust Services Criteria by criterion ID and a cyber insurance checklist, chosen in the self-assessment scoping step or on the new Obligations tab. Requirements are rated through the Secure Controls Framework 2026.3 mappings (imported unmodified and attributed, `scripts/scf-import.py`, `docs/scf.md`); where the SCF has no CSF mapping an Emruz mapping is used and assessors can set the status. Evidence requests come from the SCF Evidence Request List, grouped by area in the client portal and workbench; one file or link can answer several requests and counts for every requirement they support. The hand-made framework crosswalk is retired: related 800-171, ISO and SOC 2 IDs now come from the SCF, and frameworks chosen in earlier self-assessments carry over as obligations. Reports add the assessment team with credentials (set on the staff page) and estimated client staff hours. New redacted sample report at `/assessments/sample-report`. Migration 029.
- Kits review follow-ups (#70): account merges run in one transaction and a purchase that confirms after its account was merged goes to the account that kept it; kit subscriptions act on their current state in Stripe, follow a plan switch to another kit, and stay ended after a refund; the per-account MCP limit applies before the global one; two kits release items can't share a folder; revoking from the wrong client no longer spends the real client's refresh token; staff revoke keeps its reason; staff are alerted if the lifetime offer sells past its cap.
- Kits launch conditions (#71): `/kits` leads with the Release Kit, with the Founder and Marketing Kits as add-ons and the all-kits bundle after them. New `/kits/security` security and data statement for the kits MCP server, linked from `/kits`, the app consent page and the privacy policy. The buy form asks what made the buyer buy now and stores it with the purchase; kit subscriptions store whether they are monthly or annual (migration 024). `/admin/kits` shows paying accounts outside Emruz (leaving out emruz.com, admins and email addresses staff add on the page, migration 025) by kit and plan, free-to-paid conversion, purchase triggers, founding lifetime sold, and the 90-day review against the kill lines from a launch date set on the page (migration 026). A results section on `/kits` appears once there are published customer results.
- Site settings (#74): business settings move from Netlify environment variables to the database (migration 027) and are changed on the new `/admin/settings` page, live within 30 seconds with no redeploy: the kits and Motiv sales switches, the founding lifetime offer's last day, the kits release hold, Motiv seats, lease length and past-due grace, the Motiv Stripe price IDs, sales tax at checkout, and the contact, assessment, alert and reply-to addresses. Each value is checked (days, number ranges, email addresses, Stripe price IDs against Stripe, release tags against the release), needs a recent sign-in, and every change is logged with who, the old value and the new value. The kits launch date moves to the same table. The old variables are no longer read; the page lists any still set in Netlify. See `docs/site-settings.md`.

## v202611.8

- Emruz kits over MCP (#67): emruz.com serves the Emruz kits to Claude and other MCP apps at `/api/mcp`, with emruz.com as the OAuth 2.1 sign-in. Free skills work with any account; paid skills need an entitlement for their pack. Staff grant and revoke kits on `/admin/kits`; accounts see their kits and disconnect apps on `/motiv/account#kits`. The site follows the newest published emruz-kits release (or `SKILLS_REF`). Migration 021.
- Kit packs on sale (#68): new `/kits` page in the main menu with the Release, Founder and Marketing Kits and an all-kits bundle. Each can be bought once (held at the release bought, with a lower upgrade price for newer releases) or by monthly or annual subscription (always the latest release). Checkout needs a signed-in account; buy buttons show when `KITS_SALES_OPEN=true`. Stripe prices are found by lookup key, so no price environment variables. A founding lifetime offer on All kits ($549, every future release) runs for the first 152 buyers, until 31 December 2027. Subscriptions that end, refunds and lost disputes end the kit; subscribers manage billing from the account page. Migration 022.
- Review fixes (#68): merging accounts moves kit purchases instead of deleting them (migration 023 stops kit purchases being deleted with an account); anonymous MCP traffic no longer counts toward the global MCP limit; per-IP limits apply before shared totals; an older held release serves only skills from the same pack; the site keeps serving the last good kits release when GitHub is unreachable at start-up; delayed payment methods grant the kit when the payment confirms; an unpaid kit subscription that is paid again gets its access back; staff revoking a purchased kit subscription cancels it in Stripe; checkout and billing errors show a message instead of an error page; staff viewing as a customer cannot buy or open billing.

## v202611.7

- `npm run ship -- "Title" --review` runs the PR review in Claude Code without opening it, then ships. It runs only when the branch has no valid review record.
- The backup keeps branches and tags deleted on GitHub (no longer pruned). `npm run backup` run by hand now fails when the backup fails; the monthly run from ship still only warns.
- The backup runs when the last one is 30 or more days old. It never prunes, even with fetch.prune set, and shows git's error when a refresh fails.
- `npm run ship` shows check progress on each poll and finishes when GitHub shows the pull request mergeable, or when every check has passed on two polls in a row. A check that has a result counts as done even if GitHub still shows it running. Any failed check stops the merge, a single failed poll is retried, a required check on main that hasn't started counts as waiting, and the wait gives up after 30 minutes (`SHIP_CHECK_TIMEOUT`) with a message.
- `npm run ship` checks the review record before the slow checks, and stops on uncommitted changes other than the record unless `--review` is given. With `--review`, ship stops if the review changed anything other than the record. The push uses `--force-if-includes`, so commits pushed to the branch on GitHub aren't overwritten.
- The review gate counts a deleted file even when git would call it a rename, and reads the first `Commit:` and `Critical:` lines strictly. The pr-review-record check now runs the same gate script.
- Dependabot pull requests pass the review record check with a note, as long as Dependabot made the last push. Don't use Update branch on GitHub; rebase on main instead.
- The pre-push hook blocks pushes to main only, so rebased feature branches can be pushed. The pre-commit hook says "gitleaks error" when gitleaks itself fails. Re-running `scripts/install-hooks.sh` no longer warns about its own hooks.
- The security checks workflow uses the Node version in .nvmrc, like the other checks.
- CODEOWNERS covers scripts/, package.json, netlify.toml and LAUNCH/reviews/. LAUNCH docs mark links to the reports kept out of the repo as local only.

## v202611.6

- `npm run ship` refreshes a mirror backup of the repo in ~/Backups once a month, after the merge. `npm run backup` refreshes it now. A failed backup prints a warning and never stops the ship.

## v202611.5

- `npm test` runs every test file in tests/ and fails if any fails.
- Added `test:revocation`, so the revocation rules are now tested.
- `npm run ship`, `npm run preview` and `npm run local` run the tests after lint (`--fast` skips them in local).
- CI runs `npm test` on every pull request instead of only the licensing tests.
- Added this changelog. `npm run ship` stops when it has no section for the version in package.json, and `npm run bump` reminds you to add one.
- Home page: the Security, Cloud and AI assessment tiles each have their own description, and one Explore All Assessments button replaces the three Learn More buttons.
- Services menu: clicking Services opens the Services page, the arrow next to it opens the menu, and All services is at the top of the menu.
- Managed security: posture, identity, network access, training, data and backup services are individual services, shown with the EDR, MDR, XDR and ΔDR editions on the compare page and no longer called add-ons.
- The capability glossary on the compare page and the EDR, MDR, XDR and ΔDR pages lists the individual services, each linking to its page.
- Schedule buttons open the contact form with the topic filled in: the assessment's name on the Assessments tiles and service pages, or "Assessment" elsewhere.

## v202611.4

- Motiv reports accept problem reports and feature suggestions as well as crashes, and file them with error, bug or enhancement labels.
- Motiv privacy notice covers problem reports and feature suggestions.

## v202611.3

- Managed Security tile in black with a text link.
- Self-Assessment button in page headers and the menu bar; the Assessments menu is gone.
- Live search on every admin and workbench list.

## v202611.2

- Motiv moves to the top-level menu; Managed Security sits under Services.
- The Products page is folded into Services, with a Managed Security tile and the add-on security services.
- Motiv admin: an actions menu on each customer row, including resending the welcome email.

## v202611.1

- Motiv onboarding: download page, step-by-step welcome email and activation help.
- Admin can send the welcome email to one licence or to everyone not yet registered.
- Motiv admin customer list shows registered computers out of seats.
- `npm run ship` and `npm run preview` link the GitHub issue and close it on merge.
- Releases use vYYYYMM.# numbers, set with `npm run bump`.
