#!/usr/bin/env bash
# Is vendor/emruz-brand pinned to the newest Emruz/emruz-brand release? (#101)
#   scripts/brand-pin.sh          warn when behind (CI and npm run local), exit 0
#   scripts/brand-pin.sh --strict fail when behind or when it can't tell (npm run ship)
# Compares commits, not tag names: emruz-brand gives some commits two tags (v2026.12.3 and v26.12.3).
# Needs gh signed in with read access to Emruz/emruz-brand (GH_TOKEN in CI). How to bump: docs/brand.md.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

REPO=Emruz/emruz-brand
STRICT=0
[ "${1:-}" = "--strict" ] && STRICT=1

say() { # warning in GitHub Actions, plain text elsewhere
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::warning title=emruz-brand::$1"; else echo "emruz-brand: $1" >&2; fi
}
unsure() {
  say "$1"
  [ "$STRICT" = 1 ] && exit 1
  exit 0
}

pinned="$(git rev-parse -q --verify HEAD:vendor/emruz-brand 2>/dev/null)" || unsure "vendor/emruz-brand is not committed in HEAD."
command -v gh >/dev/null || unsure "gh is not installed, so the pin can't be checked."
latest="$(gh release view --repo "$REPO" --json tagName --jq .tagName 2>/dev/null)" || unsure "can't read the newest $REPO release (gh auth?)."
latest_sha="$(gh api "repos/$REPO/commits/$latest" --jq .sha 2>/dev/null)" || unsure "can't read the commit of $latest."

if [ "$pinned" = "$latest_sha" ]; then
  echo "emruz-brand: pinned to the newest release, $latest."
  exit 0
fi

say "vendor/emruz-brand is at ${pinned:0:12}, behind the newest release $latest (${latest_sha:0:12}). Bump it: docs/brand.md."
[ "$STRICT" = 1 ] && exit 1
exit 0
