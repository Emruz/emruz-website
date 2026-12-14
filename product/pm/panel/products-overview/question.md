## Triage
Level: full. Decided by novelty (the first public overview of every Emruz product and the first public description of Partner Workbench beyond "not released yet") and blast radius (the page is linked from the header, footer, home and sitemap, so a wrong status or claim shows site-wide). Risk and scope are low (copy and labels, easy to reverse). Chosen by pm-kit, 2026-12-14; the owner asked the PM to run it with the resources it needs. Roles: ux-researcher, enterprise-buyer, pricing-strategist, product-designer, support-engineer, plus red-team.

# Products overview (/products, issue #186): status labels and the Partner Workbench card

## Decision
How the new /products page labels each product's status, and what the Partner Workbench card offers a visitor while it is unreleased.

## Options
- **A. Two statuses.** "Available" (Motiv, Emruz kits) and "Coming" (Motiv Brain, Emruz Suite, Partner Workbench). Each Coming card names the next step its own page already offers: Brain, join the waiting list or reserve a founder's place; Suite, reserve a founder lifetime; Partner Workbench, no call to action (its card opens /products#workbench, which describes it and says it is not released yet).
- **B. Three statuses.** "Available" (Motiv, Emruz kits); "Reserve now" (Motiv Brain, Emruz Suite: founder reservations open, nothing charged until Brain is released); "Not released yet" (Partner Workbench, no call to action, card opens /products#workbench).
- **C. Three statuses plus a Workbench contact link.** As B, but the Partner Workbench section ends with "Run assessments for clients? Tell us" linking to /contact, so consultants and service providers can register interest before release.

## Brief

### The page (owner, issue #186)
- /products shows every Emruz product: what it does, who it's for, its status (available, beta, coming) and a link to its page. Product pages stay where they are (/motiv, /motiv/brain, /kits, /suite). Partner Workbench has no public page yet; its card opens /products#workbench, with wording from the owner.
- No claim about a product beyond what its own page says. Wording goes through copy-review.
- Linked from header nav, footer Products column, home products band, sitemap, not-found search.
- Managed security (EDR, MDR, XDR) is resold from WhiteDog Cyber and is not on this page; it lives under /services.

### Facts per product, from the site today (2026-12-14)
- Motiv: available on macOS, Windows and Linux. Free to start, Pro from $9 a month. For people on client calls who want meetings recorded and summarized on their own computer.
- Emruz kits: available. Claude skills that check releases, validate a business, build decks and help make technical decisions. Free Kit to start; kits from $79; Kit Pass for all of them.
- Motiv Brain: not released. Private, local memory for AI tools. The site offers a waiting list and a founder's reservation (charged at release); a small group tests a command-line version by applying through the form. Planned as a desktop app.
- Emruz Suite: not sold yet. Motiv Pro, Motiv Brain and the Kit Pass together. Until Brain is released only a founder lifetime reservation is offered, charged at release. Live payment prices for it are not set up yet.
- Partner Workbench: not released. The owner's description: "a SaaS product for managing and performing assessments". The /privacy, /eula and /security sections for it say "not released yet". Paid partner plans are planned for a later release; pricing is not public.

### Draft Partner Workbench section (the same in every option; copy-review follows)
"Partner Workbench. For security consultants and service providers who run assessments for their clients. Plan the assessment, collect answers and evidence, score maturity against NIST CSF 2.0, and produce the report in one place. Not released yet."
Basis in the code today: maturity scoring 0 to 5 per NIST CSF 2.0 subcategory, evidence required at level 3 and above, CSF tier and gap rollups, reports; partners can run guided self-assessments for their own customers.

### Personas (product/pm/personas.md, all unvalidated: no customers yet)
1. Solo consultant on client calls (Motiv). 2. Founder building with AI coding tools (kits). 3. AI power user re-explaining context (Brain). 4. Technical solo founder running a one-person company (all three; the Suite). 5. IT or security lead facing an audit (services, secondary). No persona exists yet for the Partner Workbench user (consultants and service providers who assess clients).

### Constraints
- No paying customers yet; pre-revenue. [owner]
- The contact form exists at /contact; there is no Workbench waiting list and adding one is out of scope for #186. [owner, issue scope]
- Statuses must stay true as products ship; the page is static content in the repo, changed by a deploy (each deploy costs credits). [owner]
