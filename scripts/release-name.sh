#!/usr/bin/env bash
# Prints the release name for the version in package.json: vYY.MM.# (#141).
# package.json keeps it as YY.M.# because npm versions can't have leading zeros,
# so the month is padded here: 26.1.1 is v26.01.1, 26.12.2 is v26.12.2.
#   bash scripts/release-name.sh
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(node -p "require('./package.json').version")"
IFS=. read -r yy m n <<<"$version"
printf 'v%s.%02d.%s\n' "$yy" "$((10#$m))" "$n"
