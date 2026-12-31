#!/usr/bin/env bash
# Prints the T3 Code version this commit is based on and the version its next release gets.
#   starcode/tools/version.sh          for example: t3=0.1.18 version=0.1.18-starcode.2
set -euo pipefail
# Nightly also holds the stable releases, and main the nightlies that came before one.
case ${CHANNEL:-$(git branch --show-current)} in
  nightly) t3=$(git log -1 --format=%s --grep='^T3 Code v[0-9.]*-nightly') ;;
  *) t3=$(git log -1 --format=%s --grep='^T3 Code v[0-9.]*$') ;;
esac
t3=${t3#T3 Code v}
last=$(git ls-remote --tags --refs origin "v$t3-starcode.*" | sed -n 's/.*-starcode\.\([0-9]*\)$/\1/p' | sort -n | tail -n 1)
printf 't3=%s\nversion=%s-starcode.%s\n' "$t3" "$t3" "$((${last:-0} + 1))"
