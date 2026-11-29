# Spec: Site-wide
| # | What you see | Why it matters | Fix | Severity |
|---|---|---|---|---|
| S1 | No custom `not-found.tsx` or `error.tsx` | A wrong link or a crash shows the framework default page with no way back | Branded 404 and error pages with search, home and contact | major |
| S2 | Global focus-visible outline uses the old #2563eb variable | Will change with the token batch | Point it at `--color-focus` | minor |
| S3 | `summary` and `[tabindex]` elements not in the global focus rule | Keyboard users lose focus on FAQ items | Add them to the rule | major |
| S4 | No Motiv Brain page | A core product can't be found | Requirement routed to pm-kit | blocker |
