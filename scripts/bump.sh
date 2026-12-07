#!/usr/bin/env bash
# Sets the release number to vYY.MM.# for the current month (#141).
#   npm run bump
# The first release in a month is .1, then .2 and so on. package.json keeps it
# as YY.M.# (npm versions can't have leading zeros); scripts/release-name.sh
# prints the padded name. BUMP_MONTH=YYYY-MM overrides the month (tests only).
set -euo pipefail
cd "$(dirname "$0")/.."

ym="${BUMP_MONTH:-$(date +%Y-%m)}"
yyyy="${ym%-*}"
mm="${ym#*-}"
yy="${yyyy:2:2}"
m="$((10#$mm))"

current="$(node -p "require('./package.json').version")"
IFS=. read -r cur_major cur_minor cur_patch <<<"$current"
if [ "$cur_major" = "$yy" ] && [ "$cur_minor" = "$m" ]; then
  n=$((cur_patch + 1))
elif [ "$cur_major" = "$yyyy$mm" ]; then
  # Old vYYYYMM.# numbering (YYYYMM.#.0): keep counting this month
  n=$((cur_minor + 1))
else
  n=1
fi

npm version "$yy.$m.$n" --no-git-tag-version --allow-same-version >/dev/null
release="$(bash scripts/release-name.sh)"
echo "Release $release"
echo "Add a \"## $release\" section to CHANGELOG.md before you ship."
