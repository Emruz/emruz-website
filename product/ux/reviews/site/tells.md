# Tells check: emruz.com (local build, 2026-11-28)

Checked against ux-tells-check/tells.md and the Deliberate choices in DESIGN.md.

| Tell | Status | Evidence | Note |
|---|---|---|---|
| T-TYPE-1 one sans everywhere | pass | Outfit headings, Source Sans 3 body (#161) | Deliberate choice |
| T-TYPE-5 Title Case buttons | flagged | "Schedule an Assessment" (11), "Get in Touch" (18), "Explore All Assessments", "Send Message"; others use sentence case | Pick one; sentence case unless the voice guide says otherwise (routed to marketing-kit) |
| T-COLOR-1 purple/indigo-to-blue gradient brand | flagged | 32 `bg-gradient-to-br`, home hero blue-to-purple, `to-purple-50/500` | DESIGN.md left this open; see review finding 6 |
| T-COLOR-2 gradient text | flagged | 1 use of `bg-clip-text` | Solid color |
| T-COLOR-3 framework default palette | passed (recorded) | Tailwind blue/gray | Deliberate choice in DESIGN.md |
| T-COLOR-4 low-contrast gray | flagged | `text-gray-400` on white (~50), "Powered by WhiteDog Cyber" 2.6:1, home band 3.76:1 and 3.49:1 | Fixed by the token batch |
| T-LAYOUT-1 centered hero, two buttons, three feature cards | flagged | Home: hero, two buttons, then capability cards | Lead with the user's job (home intent) |
| T-LAYOUT-3 one radius everywhere | pass | Several radii; rule now in DESIGN.md | |
| T-COMP-1 emoji as icons | pass | None | |
| T-COMP-2 blur and glow | flagged (minor) | 10 blur uses | Keep only where they aid legibility (sticky bars) |
| T-COMP-4 decorative badges | flagged (minor) | "NEW FROM EMRUZ · NOW AVAILABLE" | Fine while new; remove after launch |
| T-COPY-1 stock verbs | flagged (minor) | "unlock" ×5 (mostly "unlock Pro", which is literal), "seamless" ×3 | Replace "seamless" |
| T-COPY-2 vague buttons | flagged | Five "Learn More →" on home | Name the target |
| T-COPY-3 invented content | pass | No fake testimonials or metrics seen | |
| T-COPY-4 empty error messages | flagged | "Something went wrong." in 15 places, some without a next step | Say what to do next |
| T-MOTION-1/2 | pass | No scroll animations; 3 hover transforms | |
| T-MOTION-3 reduced motion | pass | Global rule in globals.css | |
| T-STATE-3 error state | flagged | No custom error.tsx or not-found.tsx | |
| T-A11Y-1 focus removed | flagged (minor) | ~19 admin inputs `focus:outline-none` with border only | |
| T-A11Y-5 small targets | flagged (minor) | Sub-nav tabs 34px, breadcrumb 20px on touch | |
