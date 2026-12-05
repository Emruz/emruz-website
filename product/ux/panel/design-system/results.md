# Panel results: how DESIGN.md's tokens reach the code

Triage: full (forced: first DESIGN.md, every page affected). Roles: visual-designer, accessibility, front-end-engineer, interaction-designer, user-researcher. Rounds: 1. Panelists left out: none. Text outside JSON: none.

Honest limits: simulated reviewers on general knowledge, judging descriptions rather than the screen. They can be confidently wrong and lean towards consensus. The user-researcher is not user research; the accessibility reviewer is not an audit. The owner decides.

## Monoculture check
Warning (partial): every panelist cites, among its reasons, that role-named tokens steer AI coding tools away from the drift that caused today's problems. Each also gives a separate reason (contrast checked once per pair; one focus token; one place to change color; deleting the dead variables), so the choice doesn't rest on that reason alone. The shared reason is general knowledge about AI tools, not evidence from this codebase.

## Vetoes
None.

## Choices
- A: visual-designer (high), accessibility (medium), front-end-engineer (medium), interaction-designer (medium), user-researcher (medium).
- B: none.

## Steelmen
- For B (all five): the smaller diff fixes every known defect with less chance of breaking the pages that sell, and an allowlist test still stops drift. Wins when a release is days away, there are no visual or contrast checks for the migration, and the palette is frozen with no dark mode or per-product accents.

## Dissent
None on the choice.

## Shared risks
- A one-pass migration of about 60 files can map colors wrongly (gray-500 and gray-600 both becoming text-muted) and quietly change hierarchy or contrast on product and checkout pages.
- Token names that collide in Tailwind (`border-border`, `text-text`) invite falling back to raw classes.
- Deleting the old variables before every reference moves breaks styles with no build error.
- A class-name test doesn't prove contrast or rendering.

## Flip conditions
- No way to check the migration (contrast test plus desktop and 375px screenshots) before it ships: accessibility, front-end-engineer, interaction-designer, user-researcher.
- The migration would have to ship together with product launches rather than in its own batch: front-end-engineer, interaction-designer, user-researcher.
- The owner commits to a frozen palette, no dark mode and no per-product accents: visual-designer, accessibility, front-end-engineer.

## Questions for the owner
1. Can the token migration ship in its own batch, with before and after screenshots of home and the product pages? (4 roles)
2. Is dark mode or a per-product accent for Motiv, Brain and the kits likely in the next year? (4 roles)
3. Should focus rings and reduced motion be fixed in the same batch, or as separate issues? (2 roles)
4. Add an automated contrast check (axe) alongside the class test? (1 role)

## Owner decision (2026-11-28)
A (semantic tokens), shipped as one batch (A1) after an architecture panel review.
