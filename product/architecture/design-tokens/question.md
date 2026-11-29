## Triage
Level: full (owner asked for an architecture review of the UX panel's result). Roles chosen by the owner: frontend, middleware, backend, full-stack.

# Question: how and when the design tokens reach the code

Context: emruz.com is a Next.js 16 (App Router) site on Tailwind CSS v4, deployed on Netlify (charged per deploy, so related changes are batched on a branch chain and shipped once). One founder maintains it with AI coding tools. Pre-revenue; its job is selling three software products (Motiv, Motiv Brain, Emruz kits). Server code: route handlers, server actions, a proxy (middleware) file, Postgres. Tests run on every ship (node test files, lint, type check, security scan); there are no Playwright or visual-regression tests yet.

Today colors are raw Tailwind classes in about 60 components and pages, an older set of CSS variables is mostly unused, and there are known contrast, focus-style and reduced-motion gaps. A UX panel (5 of 5) recommended semantic role tokens defined once in Tailwind's @theme (`bg-primary`, `text-body`), migrating every component, deleting the old variables, and a test that blocks raw palette classes. Its open questions: ship it in its own batch with screenshots? dark mode or per-product accents within a year? focus-ring and reduced-motion fixes in the same batch?

## Options
- **A1. One batch, everything.** Tokens, full migration of ~60 files, delete old variables, the class-ban test, focus-visible rings and a global reduced-motion rule, all on one branch, shipped as its own release with before/after screenshots of key pages at desktop and 375px.
- **A2. Staged.** Batch 1: tokens added alongside the old classes, the class test in warn-only mode, and the home, product and checkout pages migrated, plus focus and reduced-motion. Batch 2: the remaining pages, delete old variables, test switched to fail. Each batch is its own release.
- **B. Fix now, tokens later.** Fix only the known defects with palette classes and an allowlist test now; migrate to tokens later if a brand change or dark mode is planned.

Evidence: none beyond the facts above; no research pack.
