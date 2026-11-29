# Journey: Solo consultant on back-to-back client calls (Motiv)

status: approved (owner, 2026-11-28)

No user research yet: every line is from the owner's description, the built site (local build, 2026-11-28) or an estimate. Scope: `today`. Scenario: find a meeting recorder clients won't object to, and start using it.

| | Awareness | Consideration | Purchase | Onboarding | Retention | Loyalty |
|---|---|---|---|---|---|---|
| Actions | Hears of Motiv in a community post or article; lands on home or /motiv | Reads privacy, Free vs Pro, plans | Clicks Buy Monthly/Annual/Lifetime, pays in Stripe | Downloads, installs, registers the computer at /activate or pastes the MOTIV- ID | Records calls, sends summaries | Recommends to peers; adds Brain and the kits |
| Touchpoints | Community, LinkedIn (marketing-kit); home band "Meet Motiv" (ux-kit) | /motiv, /motiv/privacy (ux-kit) | Stripe checkout, /motiv/thanks, email (ux-kit, operations-kit) | /motiv/download, the app, /activate (ux-kit) | The app, /motiv/account (ux-kit) | None built |
| KPIs | Visits to /motiv from outside [estimate] | /motiv to checkout click rate [estimate] | Checkout completion [estimate] | Install to registered device within a day [estimate] | Monthly renewal rate [estimate] | Referrals, second product bought [estimate] |
| Insights | Home leads with consulting; Motiv is one band below the hero [source: home page] | Privacy story is clear and specific [source: /motiv] | Three plans, clear prices and cancel terms [source: /motiv] | Mac builds are signed and notarized and Linux builds are signed; Windows builds aren't signed yet, so Windows shows a SmartScreen warning on first open [owner]. Mac needs Apple Silicon [source: /motiv/download] | Value depends on the app, not the site | No referral, no link to the other products from /motiv [source: /motiv] |
| Emotion | 0: has to look past consulting to find it [estimate] | +2: "audio never leaves" answers the worry [estimate] | +1 [estimate] | Mac and Linux +1; Windows -2: SmartScreen warning, then a code step before Pro works [estimate] | +1 [estimate] | 0 [estimate] |

## Moments that matter
- Lowest point: on Windows, the first open of the app (SmartScreen warning, then registering the computer). On Mac and Linux, the code step. Peak-End Rule ([lawsofux.com/peak-end-rule](https://lawsofux.com/peak-end-rule/)): this low point colors how the whole purchase is remembered.
- First value: the first summary after a real call.
- End: no follow-up after the first week; the journey just stops.

## Opportunities (ranked)
1. Make the first open smooth on Windows: a signed Windows build, and a "you may see this warning, here's why" note on the Windows download until then. Onboarding. operations-kit (signing), ux-kit (note).
2. Put the software up front on the home page for this persona. Awareness. ux-kit, marketing-kit.
3. Link Motiv to Brain and the kits ("works with"). Loyalty. ux-kit, pm-kit.
4. A first-week email: how to get the best summaries. Retention. marketing-kit.

## Routed
- operations-kit: a signed Windows build (Mac is signed and notarized, Linux is signed).
- marketing-kit: first-week email.

Inputs read 2026-11-28: product/pm/personas.md, style guide, home, /motiv, /motiv/download, /activate. Missing: brand identity and voice, research notes, requirements, roadmap.
