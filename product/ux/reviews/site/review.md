# UX review: emruz.com, software-first (local build, 2026-11-28)

Scope: the flows in the run plan, checked at desktop and 375px. Specs with details: product/ux/specs/. Journeys and intent: product/ux/journeys/, product/ux/intent/. No user research: findings rest on principles and the owner's stated goals.

## Observed
Home: consulting headline and two consulting buttons fill the first screen; Motiv is one band below; capabilities, assessments, why Emruz, how we work, FAQ, contact follow. Kits and Motiv Brain don't appear. /motiv: clear privacy story, Free vs Pro, three plans. /kits: hero "Emruz Release Kit", See prices, four kit cards and an all-kits bundle plus a founding lifetime offer, FAQ. /motiv/download and /activate: clear numbered steps. /signin: email link (SSO buttons hidden locally because providers aren't configured here).

## Findings
| # | Where | What you see | Principle or tell | Impact on the persona | Fix | Severity | Effort |
|---|---|---|---|---|---|---|---|
| 1 | Home, first screen | Consulting headline and CTAs; no product named | [Jakob's Law](https://lawsofux.com/jakobs-law/) (software sites lead with the product), T-LAYOUT-1 | Software buyers leave thinking it's a consultancy | Lead with Motiv, Motiv Brain and the kits and how they work together; services in a "For businesses" block | blocker | medium |
| 2 | Site | No Motiv Brain page | [Peak-End Rule](https://lawsofux.com/peak-end-rule/) (journey ends at a dead end) | A core product can't be learned about or bought | Brain product page (requirement to pm-kit) | blocker | large |
| 3 | Home, /motiv, /kits | No page says how the three products work together | [Law of Common Region](https://lawsofux.com/law-of-common-region/) (related things shown apart) | The main pitch, compounding value, is missing | Ecosystem section on home, "Works with" blocks on each product page | major | medium |
| 4 | /kits | Primary is "See prices"; "Start free" is buried; h1 names one kit | [Von Restorff Effect](https://lawsofux.com/von-restorff-effect/) | Fewer free starts, which are the path to paid | "Start free" as the one filled primary; h1 "Emruz kits" | major | small |
| 5 | /kits pricing | $549 lifetime and $149 one-time all-kits offers side by side; buttons named only "Buy"/"Subscribe" | [Hick's Law](https://lawsofux.com/hicks-law/), [Choice Overload](https://lawsofux.com/choice-overload/) | Hesitation or the wrong purchase | One all-kits card with two clearly different choices; named buttons | major | small |
| 6 | Home hero and bands | Blue-to-purple gradients, two failing contrast pairs | T-COLOR-1, T-COLOR-4 | Looks templated; some text hard to read | Approved contrast fixes; decide whether gradients stay (owner taste once contrast passes) | major | small |
| 7 | Home | Eight filled buttons, five identical "Learn More →" | Von Restorff Effect, T-COPY-2 | Nothing stands out; screen readers hear five identical links | One primary per section; named text links | major | small |
| 8 | /kits connect | One line: add the URL to Claude | [Tesler's Law](https://lawsofux.com/teslers-law/) (complexity left with the user) | First-time MCP users stall before value | Per-app steps with copy buttons and a screenshot | major | medium |
| 9 | /motiv/download (Windows) | No note about the unsigned-build warning | Peak-End Rule (worst moment of onboarding) | Refunds or abandoned installs | A short "what you'll see" note until the build is signed | major | small |
| 10 | Site | No custom 404 or error page; many "Something went wrong." messages with no next step | T-STATE-3, T-COPY-4 | Dead ends | Branded 404 and error pages; every error says what to do | major | medium |
| 11 | FAQ, custom controls | `summary` and `[tabindex]` not in the global focus rule | T-A11Y-1 | Keyboard users lose their place | Add to the focus rule | major | small |
| 12 | /signin | Copy mentions only Motiv; SSO order needs checking live | [Jakob's Law](https://lawsofux.com/jakobs-law/) | Kits and Brain buyers unsure it's the same account | "One Emruz account for Motiv, Motiv Brain and the kits"; Google and Microsoft first | minor | small |
| 13 | Buttons | Title Case and sentence case mixed | T-TYPE-5 | Looks inconsistent | One case (voice guide) | minor | small |
| 14 | /motiv, /kits on touch | 34px tabs, 20px breadcrumb | [Fitts's Law](https://lawsofux.com/fittss-law/), T-A11Y-5 | Mis-taps | 44px targets | minor | small |
| 15 | /motiv plans | Three equal buttons, no recommendation | Hick's Law | Slower choice | Recommend Annual | minor | small |

## Ranked fixes (top five first)
1. Home leads with the three products (finding 1). blocker.
2. Motiv Brain page (finding 2). blocker; needs a requirement first.
3. Ecosystem: how the three work together, on home and each product page (finding 3).
4. Kits: "Start free" as primary, clear all-kits offers, named buttons (findings 4, 5).
5. Kits connect guide per app (finding 8).
6. Design-token batch (A1), which also fixes findings 6 (contrast) and 11 (focus).
7. Windows download note (9); 404 and error pages (10); home button weights (7).
8. Minor: sign-in copy (12), button case (13), touch targets (14), recommended plan (15).

## Routed
- pm-kit: Motiv Brain requirement and page; cross-product bundle; the two all-kits offers.
- marketing-kit: home positioning (software first), voice guide (button case, error message wording, "seamless").
- testing-kit: contrast test, focus test for summary and custom controls, 404 and error page tests.
- operations-kit: Windows code signing.

## Owner decision (2026-11-28)
Ranked fixes accepted as listed.
