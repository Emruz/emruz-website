# Spec: Motiv product page (/motiv)
Mode: check.

## Hierarchy
- Primary above the fold: Get Pro (filled). Then Download (outline). Plans: Buy Monthly, Buy Annual, Buy Lifetime (three equal filled buttons).
- Scan: layer-cake; sub-navigation (Overview, Privacy, Free vs Pro, Plans).

| # | What you see | Why it matters | Fix | Severity |
|---|---|---|---|---|
| H1 | h1 is just "Motiv" | Headings should say what the page offers | h1 "Motiv: private AI meeting notes"; keep the strapline | minor |
| H2 | Three plan buttons with equal weight | Hick's Law; no recommended choice | Mark Annual as recommended (one month free) with weight, others outline | minor |
| H3 | No mention of Motiv Brain or the kits | The ecosystem pitch is missing where buyers decide | A "Works with Motiv Brain and the kits" block before Plans | major |
| H4 | Indigo buttons and accents | Approved: one brand blue | Migrate with the token batch | minor |

## States
- Buy buttons post to /api/motiv/checkout and redirect to Stripe. Check the busy state while the redirect happens (no pressed or loading state seen in the code). | S1 | major |
- If checkout fails (Stripe down, sales closed), the user needs a plain message and a way back. Needs a check in the route. | S2 | major |

## Responsive
| # | Width | What you see | Fix | Severity |
|---|---|---|---|---|
| R1 | 375 | Sub-navigation tabs 34px tall | 44px touch targets (Fitts's Law) | minor |
| R2 | 375 | Breadcrumb "Home" link 20px tall | Pad to 24px minimum | minor |

## Feedback
- Plans state renewal and cancellation next to each button. Pass.
