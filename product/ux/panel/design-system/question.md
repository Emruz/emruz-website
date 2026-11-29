## Triage
Level: full (forced). Criteria: first-time artifact (the first DESIGN.md for emruz.com); blast radius high (every page and component). Chosen by ux-kit per its forced-full rule; owner approved the run plan 2026-11-28.

# Decision: how DESIGN.md's tokens reach the code

emruz.com is a Next.js (App Router) site on Tailwind CSS v4, built and maintained by one founder with AI coding tools. Pre-revenue. The owner's focus is selling three software products (Motiv, a privacy-first meeting recorder; Motiv Brain, private memory for AI tools; Emruz kits, Claude skills for shipping safely); consulting is secondary. The owner is not a designer.

Today colors are raw Tailwind classes scattered across ~60 components and pages (`text-gray-900` 388 uses, `text-gray-600` 288, `text-gray-500` 283, `bg-blue-600` 65, `text-indigo-700` 25...). An older set of CSS variables in globals.css is mostly unused. Known problems: indigo on two product pages where the approved guide says one blue; `text-gray-400` (2.6:1) on white in ~50 places; two failing color pairs on home; five corner radii with no rule; focus styles in only 14 files; reduced motion handled in 1 file.

The approved style guide defines semantic roles: bg, surface, surface-tint, text, text-body, text-muted, primary, primary-hover, accent, dark, border, border-input, focus, plus status colors. Radius 8px for inputs/buttons/small cards, 12px for large cards, full for tags.

## Options
- **A. Semantic tokens in Tailwind's @theme.** Define role tokens once (`--color-primary`, `--color-text-body`...) so classes read `bg-primary`, `text-body`, `border-border`. Migrate every component in one pass; delete the old variables; add a test that fails on raw palette classes (`blue-600`, `gray-400`, `indigo-*`) in src/. A color change is a one-line edit; AI tools see role names.
- **B. Keep Tailwind palette classes, constrain them.** Keep `bg-blue-600`, `text-gray-600` etc. DESIGN.md maps each role to one palette class. Fix only the known problems (indigo to blue, gray-400 on light, the two home pairs, radii). Add a test that allows only the mapped classes. Smaller diff; changing the brand color later means a find-and-replace.

## Brief
- Persona summary: the site sells mostly to solo founders, consultants and developers; first impressions on product pages decide purchase. Intent for home: a visitor names the three products in 10 seconds.
- Worst case for this decision: a large migration breaks pages or contrast before the next release, or the system drifts again because nothing stops raw classes.
- Constraints: WCAG 2.1 AA; one maintainer using AI coding tools; Netlify charges per deploy, so changes batch; tests run on every ship.
