# Spec: Kits product page (/kits)
Mode: check.

## Hierarchy
- Intent primary: Start free. Built primary above the fold: See prices (filled); "Connect your app" lower.
- 29 interactive elements; 6 filled Buy buttons plus Subscribe buttons per kit.

| # | What you see | Why it matters | Fix | Severity |
|---|---|---|---|---|
| H1 | Primary is "See prices", not "Start free" | The free start lowers risk; intent's primary action is buried | Make "Start free" the filled primary; "See prices" a text link | major |
| H2 | h1 is "Emruz Release Kit" on a page selling four kits | Confuses what the page is | h1 "Emruz kits"; Release Kit as "Start here" | major |
| H3 | Two all-kits offers: $549 lifetime founding offer and $149 one time | Hick's Law; the difference (every future release vs this release) is easy to miss | Show one all-kits card with two choices, each with a one-line difference | major |
| H4 | Many buttons labeled just "Buy" and "Subscribe" | Screen readers list identical names; a buyer can't tell them apart out of context | Visible or accessible names: "Buy Release Kit", "Subscribe to Founder Kit monthly" | major |
| H5 | No mention of Motiv or Motiv Brain | Ecosystem missing | A "Works with Motiv Brain" block | major |

## Feedback
- "Connect your app" is one line with a URL. Add per-app steps (Claude desktop, Claude Code) and a copy button that confirms the copy. | F1 | major |

## Responsive
| # | Width | What you see | Fix | Severity |
|---|---|---|---|---|
| R1 | 375 | Sub-navigation tabs 34px tall; 24 targets under 44px | 44px targets on touch | minor |
