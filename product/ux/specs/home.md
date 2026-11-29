# Spec: Home (/)
Mode: check (built UI, local build 2026-11-28, desktop ~618px pane and 375px).

## Hierarchy
- Actions on the page: Schedule an Assessment (twice), Explore Services, Meet Motiv, 5 × Learn More, Compare editions, Explore All Assessments, Get in Touch, FAQ items, chat.
- Intent primary: open a product page (Motiv, Brain, kits). Built primary: Schedule an Assessment.
- First view at 375px: consulting headline, consulting paragraph, Schedule an Assessment, Explore Services. No product named. Motiv starts below the fold; kits and Brain don't appear anywhere on the page. Page is 9,252px tall at 375px.
- Scan pattern: layer-cake (headed sections).

| # | What you see | Why it matters | Fix | Severity |
|---|---|---|---|---|
| H1 | First view sells consulting; no product is named | Fails the intent check (name the three products in 10 s); software is the owner's focus | Lead with the three products and how they work together; services one row lower | blocker |
| H2 | Kits and Motiv Brain aren't on the home page at all | Two of three products are invisible from the main entry | Add both, each with a one-line value and a link | blocker |
| H3 | Eight filled buttons, including five equal "Learn More →" | Von Restorff Effect: when everything is emphasized nothing is; Hick's Law | One filled primary per section; "Learn More" as text links named for the service ("vCISO details") | major |
| H4 | "Learn More →" repeated five times | Screen readers list five identical link names | Name each link for its target | major |
| H5 | Very long page (9,252px at 375px), consulting sections first | Cognitive Load; software visitors scroll past content that isn't for them | Shorter home: products, how they connect, then a compact "For businesses" block linking to services | major |

## States
- Static page; no loading or empty states. The site has no custom `not-found.tsx` or `error.tsx`: a bad URL or crash shows the framework default. (finding S1, major, applies site-wide)

## Responsive
| # | Width | What you see | Fix | Severity |
|---|---|---|---|---|
| R1 | 375 | No horizontal scroll; buttons full width, 48px tall | Keep | pass |
| R2 | 375 | Hero takes the whole first screen with consulting text | See H1 | major |

## Feedback
- Global focus-visible outline present for links and buttons. Pass.

## Contrast
- "Schedule an Assessment" white on #2B7FFF: 3.76:1, fails (approved fix: brand blue). "Powered by WhiteDog Cyber" 2.6:1 fails. Dot separators 1.41:1 (decorative; mark aria-hidden).
