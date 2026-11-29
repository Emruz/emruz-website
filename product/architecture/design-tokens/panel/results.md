# Architecture panel results: how and when the design tokens reach the code

Triage: full (owner asked for an architecture review). Roles: frontend, middleware, backend, full-stack (middleware and full-stack are new role cards, defined for this run). Rounds: 1. Evidence: none beyond the question's facts. Panelists left out: none.

Honest limits: simulated reviewers on general knowledge; useful for risks and blind spots, can be confidently wrong on specifics, and lean towards consensus. The owner decides.

Monoculture check: passed. The panel split 2 to 2, and each side gave independent reasons.

## Vetoes
None.

## Choices
- A1 (one batch): frontend (medium), backend (medium).
- A2 (staged): middleware (medium), full-stack (medium).
- B: none.

## Steelmen
- For A2 (frontend, backend): migrating checkout, home and product pages first keeps the revenue path in a small, reviewable diff and ships the accessibility fixes sooner. Wins when checkout has paying customers, other batches must ship within weeks, or the owner can't review a ~60-file diff in one session.
- For A1 (middleware, full-stack): presentation-only change, instant Netlify rollback, one deploy, no mixed period where AI tools copy raw classes, no risk that batch 2 never happens. Wins when the mapping is close to one-to-one and scriptable, the diff provably touches no server files, and screenshots are cheap.

## Dissent
- For A2 (middleware): a smaller, reviewable change around checkout's server action and route handler wiring, with a separate rollback point.
- For A2 (full-stack): a first diff one maintainer can actually review by screenshot, and a warn-only test that counts the raw classes and finds edge cases first.

## Shared risks
- No visual-regression tests: a wrong mapping (e.g. text-body on a dark section) can ship unnoticed (frontend, backend, full-stack).
- A mixed period (A2) where AI tools keep adding raw classes, and batch 2 slips (middleware, full-stack; frontend's reason for A1).
- Token names clashing with Tailwind utilities (full-stack).
- AI refactors touching server code (`'use client'`, actions, Stripe redirects) while "only changing classes" (middleware).
- Server-rendered emails can't use CSS variables (backend).
- Keep token definition, migration, deletion and accessibility fixes as separate commits (backend, frontend).

## Flip conditions
- A scripted mapping covers >90% of classes, or Playwright screenshot diffs exist: A1 (full-stack).
- The diff provably touches only class strings and CSS, no server files: A1 acceptable (middleware).
- Real revenue through checkout now: A2 (backend).
- Pages about to be rewritten, or many one-off colors: A2 (frontend).
- No dark mode, rebrand or per-product accents within a year: B (all four).

## Questions for the owner
1. Dark mode, or a separate accent per product (Motiv, Brain, kits), within a year? (all four)
2. Add a small Playwright screenshot check on 5 to 8 key pages as part of this work? (frontend; full-stack and backend imply it)
3. If staged, commit to a date for batch 2? (full-stack)

## Facts checked in the repo (2026-11-28), answering panelists' questions
- Checkout takes live payments: Stripe live mode, sales open (open items).
- Checkout's Stripe calls are in route handlers (`src/app/api/motiv/checkout/route.ts`, `src/app/api/kits/checkout/route.ts`), separate from the page components.
- No class names are built from runtime strings (0 template-string palette classes found).
- Emails: `motiv-emails.ts` uses inline styles with literal colors, not Tailwind classes; no OG image routes.
- The site sets a CSP with style nonces; inline styles are blocked, so tokens must stay in CSS.

## Owner decision (2026-11-28)
A1: one batch. Open: whether to add a Playwright screenshot check, and whether dark mode or per-product accents are planned.
