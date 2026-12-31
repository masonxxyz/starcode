#!/usr/bin/env bash
# Prints the tree of a T3 Code or J3 Code commit without what Starcode does not carry.
#   starcode/tools/vendor-tree.sh <commit>
# Used by sync.sh and sync-j3.sh.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
drop=(j3)
while IFS= read -r path; do drop+=("$path"); done < <(grep -vE '^(#|$)' starcode/tools/vendor-drop.txt)
GIT_INDEX_FILE=$(mktemp -u); export GIT_INDEX_FILE
trap 'rm -f "$GIT_INDEX_FILE"' EXIT
git read-tree "$1"
git rm -r -f -q --cached --ignore-unmatch -- "${drop[@]}" >/dev/null
# T3's wordmark is not ours to pass on, and one file we need also holds it.
while IFS= read -r file; do
  blob=$(git show ":$file" | sed -E 's/M33\.4509 93V47\.56H15[^"]*/M0 0/' | git hash-object -w --stdin)
  git update-index --cacheinfo "100644,$blob,$file"
done < <(git grep --cached -lF 'M33.4509 93V47.56H15')
git write-tree
