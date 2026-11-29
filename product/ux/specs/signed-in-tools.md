# Spec: Signed-in tools
Mode: check (read only).

- Chat admin and /admin/chat were checked at desktop and 375px during #105: pass; Save disabled while read-only.
- About 19 admin inputs use `focus:outline-none` with only a border color change (2px border vs the global 2px outline). Finding: use the global focus ring. | minor |
