# DESIGN.md: emruz.com

status: tokens in code (#112)

Source: Emruz web style guide and brand.json (vault, marketing/brand, approved 2026-11-28). Voice guide: missing (marketing-kit has not written one). This file describes the system the UI should use; code changes to reach it are separate commits.

## Inventory (code as of 2026-11-28)
- Colors are Tailwind utility classes in components (`text-gray-900`, `bg-blue-600`, `text-indigo-700`...). The `:root` variables in `src/app/globals.css` (`--brand-primary #2563eb` and others) are mostly unused.
- Disagreements with the style guide:
  - Indigo (`indigo-600/700`, `bg-indigo-50`) on /motiv and /kits; the guide says one brand blue.
  - `text-gray-400` (#99A1AF) on white in about 50 places: 2.6:1, fails body text contrast.
  - Home bands: `#F3E8FF` on `#AD46FF` (3.49:1) and white on `#2B7FFF` (3.76:1) fail.
  - Five radii in use (`rounded`, `-md`, `-lg`, `-xl`, `-full`) with no rule for which goes where.
  - Focus and motion: `globals.css` already has a global `:focus-visible` outline (2px, old `--brand-primary` #2563eb) for links, buttons and inputs, and a global `prefers-reduced-motion` rule. Gaps: `summary` and custom `[tabindex]` elements aren't covered, and about 19 inputs use `focus:outline-none` with only a border change (corrected 2026-11-28; the panels were told focus styles were in only 14 files).
- No dark mode.

## Color
Semantic tokens, defined once in `globals.css` under Tailwind's `@theme`, replacing the old `:root` set.

| Token | Value | Use |
|---|---|---|
| --color-bg | #FFFFFF | Page |
| --color-surface | #F9FAFB | Alternate sections, cards |
| --color-surface-tint | #EFF6FF | Highlighted sections, selected rows |
| --color-text | #101828 | Headings |
| --color-text-body | #4A5565 | Body copy |
| --color-text-muted | #6A7282 | Captions, meta (white backgrounds only) |
| --color-primary | #155DFC | Links, primary buttons, logo on light, focus |
| --color-primary-hover | #1447E6 | Primary hover and pressed |
| --color-primary-text | #FFFFFF | Text on primary |
| --color-accent | #9810FA | Badges only |
| --color-dark | #0F172B | Footer, dark bands |
| --color-text-on-dark | #FFFFFF | Headings on dark |
| --color-text-on-dark-muted | #99A1AF | Body on dark |
| --color-border | #E5E7EB | Cards, dividers |
| --color-border-input | #D1D5DC | Inputs |
| --color-focus | #155DFC | Focus ring |
| --color-success | #16A34A | Proposal (routed to marketing-kit) |
| --color-warning | #D97706 | Proposal (routed) |
| --color-danger | #DC2626 | Proposal (routed) |
| --color-info | #155DFC | Same as primary |

Names in code (`src/app/globals.css` `@theme`, #112). Utilities read as role names; none repeat the utility (no `border-border`):
| DESIGN.md role | Token | Utilities |
|---|---|---|
| bg | --color-page | `bg-page` |
| surface, surface-tint | --color-surface, --color-surface-tint | `bg-surface`, `bg-surface-tint` |
| text, text-body, text-muted | --color-heading, --color-body, --color-muted | `text-heading`, `text-body`, `text-muted` |
| primary, primary-hover, primary-text | --color-primary, --color-primary-hover, --color-on-primary | `bg-primary`, `hover:bg-primary-hover`, `text-on-primary`, `text-primary` (links) |
| accent | --color-accent | `text-accent` (badges) |
| dark, text-on-dark, text-on-dark-muted | --color-dark, --color-on-dark, --color-on-dark-muted | `bg-dark`, `text-on-dark`, `text-on-dark-muted` |
| border, border-input | --color-line, --color-input | `border-line`, `divide-line`, `border-input` |
| focus | --color-focus | global `:focus-visible` outline |
| success, warning, danger, info | --color-{status}, -strong, -surface, -line | fill `bg-danger`, text `text-danger-strong`, notice `bg-danger-surface border-danger-line` |

Added in code to cover what the site already draws (same Tailwind values, no new colors): `surface-strong` #F3F4F6 (hover on surface, code, chips), `primary-soft` #BEDBFF (tinted borders and input focus rings), `accent-surface` #FAF5FF (badge background), `dark-raised` #1D293D (cards on dark). `dark-accent` was removed in #118 with the gradient bands. Status text uses the `-strong` shade (red-700, green-700, amber-800) because the base status colors are under 4.5:1 as text; white text sits on `danger` or `success-strong`, never on `success` or `warning`.

Rules the test enforces (`tests/design-tokens.test.mts`): no raw palette classes (`text-gray-400`, `bg-indigo-50`, `bg-white`, `[#4F46E5]`) in `src/` outside the email templates; no plain `rounded` or `rounded-md`; no `outline-none`; every pair below meets AA.

Contrast (checked against 4.5:1 body, 3:1 large text and UI):
| Pair | Ratio | Result |
|---|---|---|
| text on bg | 17.75 | pass |
| text-body on bg | 7.56 | pass |
| text-body on surface | 7.23 | pass |
| text-muted on bg | 4.84 | pass (don't lighten) |
| primary-text on primary | 5.25 | pass |
| primary on bg (links) | 5.25 | pass |
| white on accent | 5.54 | pass |
| text-on-dark-muted on dark | 6.85 | pass |
| #99A1AF on bg | 2.60 | fail: never use on light backgrounds |

## Type
- Headings: Outfit 600. Body: Source Sans 3 400 (shared with the Motiv app); 500 for buttons, labels and nav. Self-hosted woff2 with `font-display: swap`. Fallback: `system-ui, -apple-system, "Segoe UI", Arial, sans-serif`.
- Scale (size/line height px), mobile then desktop: display 36/44 → 48/56 (home hero only); h1 30/38 → 36/44; h2 24/32 → 30/38; h3 20/28; h4 18/26; body 16/24; lead 18/28; small 14/20; caption 12/16.
- Body line length 60 to 75 characters (`max-w-prose`). Reading pages (articles, legal) 768px wide.

## Space and shape
- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64, 80, 96. Section padding 64 desktop, 48 mobile.
- Container: 1280px max, 16px side padding on mobile, 24px on desktop.
- Radius by component: inputs, buttons, small cards 8px (`rounded-lg`); large cards, panels, dialogs 12px (`rounded-xl`); tags, badges and avatars full. Plain `rounded` and `rounded-md` go away.
- Borders: 1px `--color-border` on cards; inputs 1px `--color-border-input`.
- Elevation: none on cards by default; `shadow-sm` for raised cards on hover; `shadow-lg` only for menus, popovers and the chat panel.

## Motion
- Durations: 150ms (hover, color), 200ms (menus, accordions), 300ms (panels like the chat). Easing: ease-out on enter, ease-in on exit.
- Only feedback moves: hover, open and close, progress. Nothing moves on its own on marketing pages.
- `prefers-reduced-motion: reduce` turns off transforms and transitions over 150ms globally; nothing carries meaning through motion alone.

## Components
| Component | Purpose | Variants | States | Tokens |
|---|---|---|---|---|
| Button | Actions | primary, secondary (outline), ghost, danger | default, hover, focus-visible, active, disabled, loading | primary, primary-hover, primary-text, border, focus, danger |
| Link | Navigation in text | inline (underlined), nav | default, hover, focus-visible, visited (same) | primary, focus |
| Input, select, textarea | Data entry | default, with help, with error | default, focus-visible, disabled, error, read-only | border-input, focus, danger, text |
| SaveBar | Save for multi-field forms | default | enabled, disabled (read-only) | primary, border |
| Card / ServiceCard | Grouped content | plain, linked, product | default, hover (linked), focus-visible | surface, border |
| Header, AccountMenu | Site nav | desktop, mobile menu | open, closed, focus-visible | bg, text, primary |
| Footer | Site nav, legal | one | | dark, text-on-dark, text-on-dark-muted |
| Hero, PageHeader, DetailHeader | Page titles | home hero, page, detail with breadcrumbs | | text, text-body, dark |
| FAQAccordion | Questions | one | open, closed, focus-visible | border, text |
| Notice, ReauthBanner | Status messages | success, error, warning | | success, danger, warning |
| CookieBanner | Consent | one | | surface, primary |
| Chat widget | Questions | launcher, panel, embedded | open, closed, loading, error | primary, surface, dark |
| Table | Admin and pricing data | default, compact | hover row | border, surface |
| StatusPill, badges | Status | good, warn, bad, muted, info | | success, warning, danger, surface-tint |

Every interactive component shows a 2px `--color-focus` ring with 2px offset on `:focus-visible`.

## Iconography and imagery
- Lucide line icons, 2px stroke, 16 to 24px, in text-body or primary; decorative icons `aria-hidden`.
- Images: real product screenshots (Motiv, Motiv Brain, kits in Claude) with no real names or data. No stock photos and no generic AI art.
- Alt text says what the image shows and why it matters.

## Deliberate choices
| Choice | Default it replaces or keeps | Reason | Decided by | Date |
|---|---|---|---|---|
| One brand blue (#155DFC) for all products | Replaces indigo on /motiv and /kits | The three products read as one ecosystem; products are told apart by logo and name | Owner | 2026-11-28 |
| Tailwind blue/gray palette as the base | Keeps Tailwind defaults (tell: default framework palette) | Fast to build, accessible ratios, consistent; brand comes from type, logo and content | Owner (style guide) | 2026-11-28 |
| Outfit headings, Source Sans 3 body | Replaces the earlier body font, a v0 and Next.js template default (tell: template default font) | Open source, self-hosted; one body font shared with the Motiv app brand (approved 2026-12-09) | Owner | 2026-12-10 |
| Lucide icons | Keeps a common default icon set | Consistent stroke, open source, already in use | Owner (style guide) | 2026-11-28 |
| No gradient bands or decorative blobs | Replaces blue-to-purple and dark-purple gradient bands, pale purple section backgrounds and blurred or pulsing circles (tell: generic AI template) | Flat role tokens read as deliberate: bands use `bg-dark`, `bg-surface` or `bg-surface-tint`, with one brand blue. `tests/design-tokens.test.mts` fails on a gradient with an accent stop and on `blur-3xl` or `animate-pulse` decorations | Owner | 2026-12-04 |
| Light mode only | No dark mode | Small team; one theme done well first | Proposal | |
| Semantic role tokens in Tailwind @theme, applied in one batch (A1) | Replaces raw palette classes and the unused :root variables | One place to change color; role names keep AI tools from drifting; one release, one rollback point. UX panel 5 of 5 for tokens; architecture panel split 2 to 2 on batching | Owner | 2026-11-28 |

## How the tokens reach the code (decided 2026-11-28, owner: A1)
One batch on its own branch and release: define the role tokens in `@theme`, migrate all components, delete the old `:root` variables, add a test that fails on raw palette classes, add focus-visible rings and a global reduced-motion rule. Separate commits for each step. Before and after screenshots of key pages at desktop and 375px. The diff touches only class strings and CSS, never route handlers, server actions or the proxy. Emails keep inline literal colors. Panels: `product/ux/panel/design-system/`, `product/architecture/design-tokens/panel/`.

## Open proposals
- Status colors (success, warning, danger): routed to marketing-kit to confirm.
- Dark mode: not planned.

## Routed
- marketing-kit: write a voice guide; confirm the status colors.
- testing-kit: a contrast test that fails on `text-gray-400` over light backgrounds; focus-visible on every interactive element.
