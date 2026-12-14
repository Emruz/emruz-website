# PR review: feature/185-short-tags

Commit: 15649bf91c008d8e7dca32bc26a759e5533e774d
Base: c60fef93f7fd82099def36aadb6769c2badf3c13
Date: 2026-12-14
Critical: 0
High: 1
Medium: 0
Low: 2

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- Files reviewed: 10, lines changed: +84/-16
- Skipped: package-lock.json (lockfile), LAUNCH/
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths. Isolated: yes
- Sensitive paths touched: payments (release entitlement and hold logic in src/lib/server/kits/content-core.ts and sales-core.ts; admin release hold in src/lib/server/settings-core.ts); auth none; data deletion none
- Attribution: scripts/attribution_check.py not run (needed approval that was not available in this session); commit authors and messages for base..HEAD read by hand: both commits authored by Shahin Pirooz, no Claude, Anthropic, Co-Authored-By or Generated-with text. Commit text only, not a full check of diff content.

## Findings
| ID | Sev | Title | Location | Fix |
|---|---|---|---|---|
| edge-1 | High | `kit_entitlements.through_ref` CHECK accepts only the 4-digit-year tag, so a held-at-release purchase or admin grant on a short tag fails at insert | netlify/database/migrations/021_mcp_oauth.sql:57 (reached from src/lib/server/kits/sales.ts:95-96, src/app/admin/kits/actions.ts:43) | New migration replacing the CHECK with `^v([0-9]{2}\|[0-9]{4})\.[0-9]{1,2}\.[0-9]{1,4}$`, plus a test that stores a short tag |
| logic-1 | Low | `kb_hold` now passes the first-stage format check for short tags; the later knowledge base lookup rejects it with a message that does not mention format | src/lib/server/settings-core.ts:116 | Check `kb_hold` against the 4-digit pattern only, or leave as is |
| edge-2 | Low | `publishedRefs` does not deduplicate tags that compare equal, so a release published under both tag forms takes two slots and is checked twice | src/lib/server/kits/content-core.ts:74-78 | Deduplicate by parsed year, month and number, preferring the short form |

### edge-1 CHECK constraint on through_ref rejects short tags
- Problem: the diff makes `isRef` accept vYY.MM.N. The column `kit_entitlements.through_ref` still has a CHECK that allows only four-digit years, and no later migration changes it. Checkout puts the current release tag into the Stripe metadata (`src/app/api/kits/checkout/route.ts:54`, `ref: bundle.ref`). Once the newest kits release has a short tag (v26.12.9 is next, per CHANGELOG.md), a held-at-release purchase passes `isRef`, then fails the insert in the Stripe webhook after the customer has paid. Stripe retries and fails again, and the customer gets no entitlement. The admin grant at a version fails the same way with a raw database error. Nothing normalises the tag before insert. The new tests cover only pure functions, so they do not see this.
- Evidence: `through_ref text check (through_ref ~ '^v[0-9]{4}\.[0-9]{1,2}\.[0-9]{1,4}$')` (021_mcp_oauth.sql:57); `const throughRef = heldAtRelease(plan) ? m.ref : null;` (sales.ts:95).
- Fix: add a migration that drops and recreates the constraint to accept both forms, and add a test that stores a short tag. This needs to land before the first short-tagged kits release is published.
- Verifier: confirmed, High. Introduced by the diff, because before it `isRef` rejected short tags and the insert was never reached. Stays High, not Critical: it fires only once a short-tag release is the newest release.

### logic-1 kb_hold accepts short tags at the first check
- Problem: `kb_hold` shares the `release` kind with `skills_ref`, so the widened regex applies to it. A short value is refused later by `checkRelease` (`src/app/admin/settings/actions.ts:27-28`) because `kb_versions` holds only four-digit tags, so nothing wrong is stored or applied. The refusal message does not say the format is the reason.
- Evidence: `return REF.test(v) ? { ok: true, value: v } : bad(... def.key === 'kb_hold' ? 'v2026.12.1' : 'v26.12.9' ...)` (settings-core.ts:116).
- Fix: validate `kb_hold` with the four-digit pattern, or leave as is.
- Verifier: confirmed, Low. Cosmetic.

### edge-2 Duplicate tags for one release
- Problem: if emruz-kits publishes one release under both v26.12.8 and v2026.12.8, they compare equal, both stay in `publishedRefs`, and `releaseTags()` (content.ts:253-260) checks both. The served ref string depends on the order GitHub returns. No evidence in this repo that emruz-kits double-tags; `scripts/brand-pin.sh:5` shows emruz-brand does.
- Evidence: `.filter((r) => !r.draft && !r.prerelease && isRef(r.tag_name)).map((r) => r.tag_name).sort((a, b) => compareRefs(b, a));`
- Fix: deduplicate by parsed parts in `publishedRefs`.
- Verifier: confirmed, Low, speculative.

## Checked, no finding
- src/lib/server/kits/content-core.ts:50-64: REF is anchored, bounded and constant (no ReDoS). Three-digit and five-digit years are rejected. `refParts` maps years below 100 to 20YY. Compare is numeric on year, month, number. Old-form and new-form tags of one release compare equal.
- src/lib/server/kits/content-core.ts:233-242 (`decide`): an entitlement held on an old-form tag compares correctly against a short-form latest. A customer never receives a release newer than their `throughRef`.
- src/lib/server/kits/sales-core.ts:6-19, 58-92 (`holding`, `canBuy`): the duplicated parser matches content-core.ts exactly. Held and latest states are correct across both forms.
- src/lib/server/kits/launch-core.ts:143-163 (`releaseCyclesSince`): both forms normalise to the same month index and a Set de-duplicates months.
- src/lib/server/kits/content.ts:107-147, 157: every sink (GitHub API URL, blob cache keys, local file path) is guarded by `isRef`. Accepted strings contain only `v`, digits and dots, so no traversal or URL injection. Cache keys differ between forms, so one form cannot overwrite the other.
- src/lib/server/settings-core.ts:70, 115-116: stored value is the input string unchanged; error text built from fixed literals. `skills_ref` values already stored in the old form still validate.
- src/app/admin/settings/actions.ts:27-29: `kb_hold` lookup is a parameterised query; `admin()` check unchanged.
- src/app/admin/kits/actions.ts:43: admin grants still require sign-in and `isRef` or 'latest'.
- Whole of src, tests and scripts for other release-tag parsers: none missed. The `vYYYY` strings in scripts/bump.sh, scripts/brand-pin.sh and kb code are the site's own versions, brand tags or knowledge base versions.
- CHANGELOG.md, docs/*.md, package.json: version and wording only.

## Dropped
- sens-1: reported that a short `kb_hold` saves and silently fails to apply. False: `checkRelease` (actions.ts:58-59, 27-28) refuses it before saving because `kb_versions` has only four-digit tags (035_kb.sql:8). Remaining wording issue kept as logic-1.
- sens-2: `\d{4}` accepts v0026.12.9, which compares equal to v26.12.9. The permissive pattern predates the diff, and only an admin or a published tag could supply it. No consumer is harmed.

## Not reviewed
- Runtime behaviour: nothing was run. The test file tests/kits-short-tags.test.mts was read, not executed.
- Whether emruz-kits publishes both tag forms for one release (edge-2) and the actual form of the next release tag.
- Stripe webhook retry behaviour and database state in production.
- scripts/attribution_check.py and a full attribution check of the diff content (see Scope).
- package-lock.json and LAUNCH/ (skipped).
