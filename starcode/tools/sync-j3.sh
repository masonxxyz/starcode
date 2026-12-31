#!/usr/bin/env bash
# Copies new J3 Code commits to vendor/j3, with their author, so you can merge or pick them.
#   starcode/tools/sync-j3.sh
# Run by hand only. J3 Code is one person's own app: look at each change before it goes in.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
upstream=${J3_REPO_URL:-https://github.com/jeremy-prt/j3-code}
last=$(git log -1 --format='%(trailers:key=J3-Code-Commit,valueonly)' vendor/j3 | sed 's|.*/||' | grep .)
git fetch -q --no-tags --filter=blob:none "$upstream" j3
head=$(git rev-parse FETCH_HEAD)
git merge-base --is-ancestor "$last" "$head" || { echo "J3 Code rewrote its history after $last. Look at it by hand." >&2; exit 1; }
mapfile -t drop < <(grep -vE '^(#|$)' starcode/tools/vendor-drop.txt; echo j3)
start=$(git rev-parse vendor/j3) parent=$(git rev-parse vendor/j3)
for commit in $(git rev-list --first-parent --reverse "$last..$head"); do
  index=$(mktemp -u)
  GIT_INDEX_FILE=$index git read-tree "$commit"
  GIT_INDEX_FILE=$index git rm -r -q --cached --ignore-unmatch -- "${drop[@]}" >/dev/null
  tree=$(GIT_INDEX_FILE=$index git write-tree)
  rm -f "$index"
  merged=(); [ "$(git rev-list --parents -n 1 "$commit" | wc -w)" -le 2 ] || merged=(-p vendor/t3-stable)
  [ "$tree" != "$(git rev-parse "$parent^{tree}")" ] || [ ${#merged[@]} -gt 0 ] || continue
  parent=$(printf '%s\n\nJ3-Code-Commit: https://github.com/jeremy-prt/j3-code/commit/%s\n' "$(git log -1 --format=%B "$commit")" "$commit" |
    GIT_AUTHOR_NAME=$(git log -1 --format=%an "$commit") GIT_AUTHOR_EMAIL=$(git log -1 --format=%ae "$commit") \
    GIT_AUTHOR_DATE=$(git log -1 --format=%aI "$commit") git commit-tree "$tree" -p "$parent" "${merged[@]}")
done
git update-ref refs/heads/vendor/j3 "$parent"
if [ "$start" = "$parent" ]; then echo 'Nothing new in J3 Code.'; exit; fi
git log --reverse --format='%h %s' "$start..$parent" --not vendor/t3-stable
echo 'Take one with `git cherry-pick -x <commit>`, or all of them with `git merge vendor/j3`.'
