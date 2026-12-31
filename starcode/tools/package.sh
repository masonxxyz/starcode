#!/usr/bin/env bash
# Packs a finished web build for release, and prints its line for builds.txt.
#   starcode/tools/package.sh <dist folder> <output folder>
# The line: channel, version, T3 Code version, SHA-256 of the .tar.gz, SHA-256 of the .zip
set -euo pipefail
[ $# = 2 ] || { sed -n '2,4s/^# *//p' "$0"; [ "${1:-}" = --help ]; exit; }
repo=$(cd "$(dirname "$0")/../.." && pwd)
field() { python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$1/starcode.json" "$2"; }
version=$(field "$1" version)
[ -s "$1/index.html" ] || { echo "no index.html in $1" >&2; exit 1; }
stage=$(mktemp -d); trap 'rm -rf "${stage:?}"' EXIT
mkdir -p "$stage/app" "$stage/cli" "$2"
cp -R "$1/." "$stage/app/"
install -m 755 "$repo/install.sh" "$stage/cli/starcode"
install -m 644 "$repo/install.ps1" "$stage/cli/starcode.ps1"
cp "$repo/LICENSE" "$repo/NOTICE.md" "$stage/"
out=$(cd "$2" && pwd)/starcode-$version
# Same input, same archive: fixed order, times and owners.
find "$stage" -exec touch -h -d "@${SOURCE_DATE_EPOCH:-1767225600}" {} +
tar -C "$stage" --sort=name --owner=0 --group=0 --numeric-owner -cf - LICENSE NOTICE.md app cli | gzip -n9 > "$out.tar.gz"
rm -f "$out.zip"; (cd "$stage" && find LICENSE NOTICE.md app cli | LC_ALL=C sort | zip -q -X -9 "$out.zip" -@)
sum() { sha256sum "$1" | cut -d' ' -f1; }
printf '%s\t%s\t%s\t%s\t%s\n' "$(field "$1" channel)" "$version" "$(field "$1" t3Version)" "$(sum "$out.tar.gz")" "$(sum "$out.zip")"
