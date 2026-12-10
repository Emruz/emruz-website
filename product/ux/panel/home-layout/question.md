## Triage
Level: full. Criteria: blast radius high (every visitor lands here; it decides positioning for all products), risk moderate-high (a wrong call costs sales and is visible), novelty (first redesign of home around software). Chosen by ux-kit; owner asked to run it, 2026-11-28.

# Decision: home page layout for a software-first emruz.com

## Context
Emruz is pre-revenue and self-funded; the founder sells alone. The goal is 10 to 50 new software subscribers each month across three connected products: Motiv (privacy-first meeting recorder: audio stays on your computer; $9/month, $99/year, $299 lifetime), Motiv Brain (private, local memory for AI tools; page not built yet) and Emruz kits (Claude skills that test, secure and check releases; free start, then $49 to $149 one time or subscriptions). The products are worth more together: meetings in Motiv feed Brain, and Brain gives the kits project context. Consulting (vCISO, GRC, cloud, AI advisory, assessments) and resold managed security stay on the site but are secondary.

Today's home: a consulting headline ("Strategy and execution. Technical clarity without the overhead."), "Schedule an Assessment" and "Explore Services" buttons over a blue-to-purple gradient; Motiv is one band below; then six capability cards, assessments, why Emruz, how we work, FAQ, contact. Kits and Brain are absent. 9,252px tall on a phone.

## Personas
- Solo consultant on client calls (Motiv), founder building with AI coding tools (kits), AI power user who re-explains context (Brain), technical solo founder using all three (ecosystem): primary. Mostly arrive from community posts, articles or LinkedIn; often on a phone.
- IT or security lead facing an audit (services): secondary; arrives from search; desktop.

## Intent for home
Need: see in seconds what Emruz offers and go to the product that fits. Primary action: open a product page. Success check: a first-time visitor names the three products after 10 seconds. Worst case: a software visitor sees a consultancy and leaves.

## Options
- **A. One software-first home.**
  1. Hero: one line on what Emruz makes ("Private AI tools that work together"), the three products named, primary button to the products section.
  2. Three product cards (Motiv, Motiv Brain, kits): one-line value, price from, link each.
  3. "Better together": how the three connect, in three short steps.
  4. Privacy: what stays on your device.
  5. A compact "For businesses" block: consulting, assessments and managed security in one row of links.
  6. Short FAQ, footer.
- **B. Two paths from the start.**
  1. Hero: "Emruz" with two equal entry cards: "For individuals and small teams: Motiv, Motiv Brain, kits" and "For businesses: security, cloud and AI consulting".
  2. Each card leads to its own landing page (/software and /business) with the full story; home itself stays short below the fold (products strip, services strip, contact).

## Constraints
WCAG 2.1 AA; mobile first; approved style guide (one brand blue, Outfit/Source Sans 3, no generic AI art, real product screenshots); one maintainer with AI tools; Netlify charges per deploy.

## Findings that apply
Review: home first screen has no product (blocker); eight filled buttons with five identical "Learn More"; no ecosystem story anywhere; blue-to-purple gradient hero is a common template tell.
