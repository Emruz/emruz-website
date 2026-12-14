# Recommendation: products overview (#186)

## Recommendation
C, with product-designer's change to the badge: "write the badge as a state ('Founder reservations open') and keep 'Reserve' as its own button" (product-designer).

So: Motiv and Emruz kits "Available"; Motiv Brain and Emruz Suite "Founder reservations open", with "nothing charged until release" beside the action; Partner Workbench "Not released yet", and its section ends with a link to /contact?topic=Partner%20Workbench.

## Why
- "Coming" puts paid reservations and products you can't act on under one label, so visitors have to open every card (ux-researcher, pricing-strategist, product-designer, support-engineer).
- Without a next step the Workbench section is a dead end for the one persona with no evidence yet; a tagged contact link is the cheapest way to find and interview those buyers (ux-researcher, pricing-strategist).
- "Not released yet" matches the /privacy, /eula and /security Workbench sections word for word (enterprise-buyer).

## Vetoes
None.

## Challenges
- Untagged leads go cold (red-team, support-engineer): checked in the code. /contact prefills its Topic field from ?topic=, stores it and puts it in the email subject ("Website message: Partner Workbench from ..."), so these messages can be told apart with no new code.
- "Reserve now" goes stale when Brain ships, and Suite live prices aren't set (red-team, support-engineer, pricing-strategist): take Brain's and Suite's status from the same founder offer state their own pages read, not a typed label. When an offer is closed the card says "Not released yet" without a deploy. The Suite founder price is fixed in code ($799, SUITE_USD); the live Stripe price is still to set before that offer opens (batch plan).
- Questionnaires the owner can't answer yet (enterprise-buyer): reply with short, truthful "not released yet" answers; the #workbench sections of /privacy and /security get the real text at release (Ship C).
- Attention cost and over-reading a small sample (pricing-strategist, ux-researcher): accepted. Treat replies as interview leads, not demand figures.
- NIST CSF 2.0 claims appear on no other page (red-team): /products#workbench is Workbench's public page until it has one, so the claims are its own. Keep them to what the code does, say "against NIST CSF 2.0" (no endorsement), and run copy-review on them.
- Overlap with Emruz assessment services (red-team): Workbench is the tool partners use; Emruz's own assessments are a service under /services. Not a #186 change; route to founder-kit.

## Defaults
- Brain beta: no "beta" badge (Brain isn't publicly in beta). The card text says what its own page says: a small group tests the command-line version.
- Card structure: one link on the heading, stretched over the card; the reserve and contact links are separate links, never nested (product-designer).
- Contact link text: "Run assessments for clients? Tell us what you need", which starts a conversation and isn't a waiting list.
- Workbench packaging, pricing and data-handling answers: not on the page (Ship C).

## Owner calls
1. Who answers Workbench enquiries and how fast. Default: you, within 2 business days.
2. Partner Workbench wording. Default: "For security consultants and service providers who run assessments for their clients. Plan the assessment, collect answers and evidence, score maturity against NIST CSF 2.0, and produce the report in one place. Not released yet." Then copy-review.

## Revisit if
- Brain is released (Brain and Suite move to Available as their offers change).
- Nobody can answer Workbench enquiries: drop the contact link (B).
- Workbench is deferred beyond a year.

## Owner decision (2026-12-14)
Approved: C with the badge change, the defaults and both owner calls as proposed. Workbench enquiries: the owner answers, within 2 business days. Workbench wording approved as drafted; copy-review next.
Owner note for Partner Workbench itself (not this page): partners manage their own communications with their clients, so Emruz is never between a partner and its clients. Routed to the Ship C Workbench issues (#142, #143) and to a future Workbench persona.
