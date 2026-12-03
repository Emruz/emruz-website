---
status: approved
issue: 114
updated: 2026-12-02
---

# Requirement: Motiv Brain page, waiting lists, founder's offer and CLI beta

Sources: Emruz/motiv-brain `docs/roadmap.md` and `docs/design.md` (2026-11-29), `product/pm/personas.md`, panel `product/pm/panel/brain-page-audience/`, founder pricing in the vault (`founder/pricing-motiv-brain.md`, local-only), issue #114.

## Problem
People who use several AI tools a day re-explain who they are, their projects and their decisions in every new session, and their notes are spread across apps (persona 3). Founders building with AI coding tools hit the same problem on every project: each coding session starts without the project's history (persona 2). Motiv Brain is planned to fix this, but emruz.com has no page for it. These people have nowhere to learn about it or ask to hear when it ships, and we have no measure of demand before launch.

Audience: lead with persona 3, persona 2 as the main worked example, a short "better together" section for persona 4. [owner, after panel: A 3, B 1]

## Goals
- A live Brain page, marked "Coming soon", that explains what Brain will do, how it keeps data local and owned by the user, and how it works with Motiv and the kits.
- Waiting-list sign-ups tagged by source page, to measure demand and check the persona choice.
- One waiting list that any future product can reuse with no new code.
- A founder's offer reserved now and charged at release, and a free CLI beta for 50 testers.
- Updates to founders, beta testers and the waiting list, sent from admin.

## Non-goals
- Bundle pricing or one account across Motiv, Brain and the kits.
- Promising release dates.
- Showing screens that don't exist yet.
- The CLI side of the beta licence (check-in, timeout): an issue in Emruz/motiv-brain.

## Launch plan [owner, 2026-11-30]
- Brain launches with the desktop app. Before that, a free beta of the command-line version for up to 50 testers.
- Prices after launch match Motiv Pro: $9 a month, $99 a year, $299 lifetime. [owner, 2026-12-02]
- Founder's lifetime: $199, 199 places, reserved now with the card saved in Stripe, charged at release. Closes at launch.
- Beta testers: $99 lifetime for 14 days after launch; otherwise the beta licence ends.

## Stories
Persona 3 (AI power user)
- Must: understand in under a minute what Brain will do and that data stays on the user's machine, to decide if it's worth waiting for.
- Must: join the waiting list with just an email and leave with one click, so it isn't a marketing sign-up.

Persona 2 (founder building with AI coding tools)
- Must: see how Brain gives coding sessions the project's history, so it saves re-explaining.
- Should: see how Brain and the kits work together, so it builds on what they have.
- Should: apply to beta test the command-line version.

Persona 4 (solo founder using all three)
- Could: a short view of Motiv, Brain and the kits together, to see the benefit adds up.

Early supporter
- Must: reserve the founder's lifetime with a saved card, see places left, the price locked, and that nothing is charged until release.
- Must: cancel a reservation in one click before the charge.

Beta tester
- Must: get a beta licence by email once approved, and a clear offer and deadline at launch.

Owner (admin)
- Must: each product's list with counts, CSV export and a one-time "Notify the list".
- Must: review beta applicants, approve up to 50, see check-ins.
- Must: close the founder's offer (starts the 7-day notice, charges on day 7), or cancel the project (cancels all reservations).
- Must: send updates to founders, beta testers and the waiting list.

## Scope
In scope
- `/motiv/brain` page with "Coming soon" at the top: what Brain will do (memory with sources and dates, the twin); privacy (local vault, local model always, optional frontier models never used for content marked local-only); launch plan (desktop app at launch, CLI beta before); how it works with Motiv and the kits; prices after launch; founder's offer; FAQ.
- A labelled diagram of the vault and data flow in place of screenshots until real ones exist.
- Waiting list for any product: one table keyed by product, consent recorded, email confirmation, one-click leave, source page, rate limits; included in privacy export and deletion. Product names and settings in admin.
- Optional sign-up question "Which AI tools do you use?" (coding tools, chat assistants, both), and "I'd like to beta test the command-line version" with "What would you use it for?".
- A reusable "Get on the waiting list" component that takes the product key.
- Admin: lists per product with counts by status and source, CSV export, "Notify the list" sent once and logged.
- Founder's reservations: Stripe Checkout in setup mode (card held by Stripe; only Stripe IDs stored), cap and price locked, cancel link, Close offer (launch announcement email, automatic charge 7 days later, no postpone), failed-charge payment link with a 14-day hold, Project cancelled (cancel all, remove saved cards, email everyone).
- CLI beta: applicants page, approve or decline, 50-place counter, licence email, check-in list. Brain added as a product in the lease format (owner approved; Motiv leases unchanged). At launch: $99 lifetime offer for 14 days with reminders on launch day and 3 days before the end; beta leases stop being issued after that.
- Updates: compose in admin, send to founders, beta testers and/or the waiting list, logged; optional public updates list under the Brain page.
- Links from the home card and the Motiv and kits pages.

Out of scope
- Bundles, one account across products.
- Release dates.
- Phone app and home server content.
- CLI licence check-in and timeout code (Emruz/motiv-brain).

## Constraints
- Every Brain feature described as planned, not available; no dates. [owner]
- Real screenshots only; a labelled diagram is allowed. [owner]
- Sign-ups need recorded consent and email confirmation, and are covered by privacy export and deletion. [owner: issue #114]
- Card details only in Stripe; stored-card consent text at checkout; Stripe test mode only in development. [owner: project rules]
- Stripe setup starts with a walkthrough before code. [owner: project rules]
- Product names, prices, caps, dates and offer switches in the database, changed in admin, no redeploy. [owner: project rules]
- Migrations additive only, so the previous deploy still runs. [owner: project rules]
- Lease format change approved by the owner; Motiv's existing leases must keep working. [owner, 2026-11-30]
- New dependencies need owner approval. [owner]
- Checked at desktop and 375px wide. [owner: issue #114]
- Every claim on the page traces to the Brain roadmap, design doc or this requirement. [owner: issue #114]

## Assumptions
- The desktop app is ready at launch; closing the offer means it is. [owner] Check: Close is only clicked with a release build signed and tested.
- Persona 3 is the bigger audience. [estimate] Check: sign-ups per source page and the "Which AI tools" answer after 4 to 8 weeks.
- A diagram builds enough trust without screenshots. [estimate] Check: sign-up rate on the page.
- About 20 founder's reservations in the first month. [estimate] Check: admin count; under that, revisit price or message.

## Risks and actions
| Risk | Owner area | Action | When |
|---|---|---|---|
| Copy over-promises "works across tools" | Marketing, legal | copy-review against the roadmap | Before ship |
| Reservation and saved-card terms | Legal | Consent text at checkout, clear one-click cancel, owner checks terms with counsel | Before the offer is switched on |
| Something breaks after Close | Operations | Project cancelled action; Close only with a release build ready | Launch |
| Charges fail months after reservation | Operations | Payment link, 14-day hold, then place released | This branch |
| "Motiv Brain" trademark not cleared | Legal | ip-kit name check | Before go-live |
| Spam sign-ups | Operations | Rate limits, spam-trap field, email confirmation, tests | This branch |

## Done when
Page
- `/motiv/brain` is live with "Coming soon" at the top; no feature described as available; no date shown.
- States the launch plan: desktop app at launch, CLI beta before; prices after launch; founder's offer with places left.
- Every claim traces to the roadmap, design doc or this requirement, confirmed by copy-review.
- ip-kit name check done before go-live.
- Linked from the home card and the Motiv and kits pages.
- Checked at desktop and 375px with no horizontal scroll; passes testing-kit accessibility checks.

Waiting list
- Sign-up records consent, source page and the optional answers; counts only after the email link is confirmed.
- One-click leave works; sign-ups appear in privacy export and are removed on deletion.
- Rate limits and the spam trap are tested.
- A second product key works by adding it in admin and placing the component, with no code change.
- Admin lists show counts by status and source; CSV export works; "Notify the list" sends once and refuses a second send.

Founder's offer
- Hidden until switched on in admin. Reservation saves the card in Stripe test mode and charges nothing; the price is locked; places left update; the 200th reservation is refused.
- Cancel before the charge works in one click and removes the saved card.
- Close sends the launch announcement and charges every active reservation exactly once on day 7 (tested with a fake clock).
- A failed charge sends the payment link; the place is released after 14 days.
- Project cancelled cancels every reservation, removes saved cards and emails everyone; charges can no longer run.

CLI beta
- Applicants page lists applicants; approving sends a licence; the 51st approval is refused.
- Brain leases are issued and verified; existing Motiv leases are unchanged (tested).
- At launch, testers get the $99 offer with reminders; after 14 days no new Brain beta leases are issued to testers who didn't buy.

Updates
- An update sends to the chosen groups once, is logged, and excludes people who left or cancelled.

Ship
- Tests, web-app-security build mode and testing-kit pass.

## Open questions
| Question | Who answers |
|---|---|
| Is "Motiv Brain" clear to use as a name? | ip-kit name check |
| Kickstarter or a similar site for launch, or own site only? | Marketing |
| Reservation and saved-card terms in /terms | Owner with counsel |
