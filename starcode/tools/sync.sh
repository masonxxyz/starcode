#!/usr/bin/env bash
# Brings a T3 Code release into Starcode, as an ordinary merge.
#   starcode/tools/sync.sh stable|nightly [tag] [--merge-only]     (default: the newest release)
#
# stable goes into `main`, nightly into `nightly`. Run it on that branch, with nothing uncommitted.
# The release is first committed to vendor/t3-stable or vendor/t3-nightly, without the paths in
# vendor-drop.txt, and that commit is merged. See AGENTS.md for how the branches fit together.
#
# Exit codes: 0 merged or already up to date, 3 conflicts are left for you in the working tree.
# With --merge-only it runs nothing from npm, and leaves the lock file and the message catalogs to a
# later step. With GITHUB_OUTPUT set it also writes tag=, changed= and conflicts=.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
upstream=${T3_REPO_URL:-https://github.com/pingdotgg/t3code}
channel=${1:-}; shift || true
tag='' merge_only=''
for option in "$@"; do if [ "$option" = --merge-only ]; then merge_only=1; else tag=$option; fi; done
case $channel in
  stable) branch=main other=nightly filter='select(.prerelease | not) | select(.tag_name | test("^v[0-9.]+$"))' ;;
  nightly) branch=nightly other=stable filter='select(.tag_name | test("^v[0-9.]+-nightly[.][0-9.]+$"))' ;;
  *) sed -n '2,12s/^# \{0,1\}//p' "$0"; exit 1 ;;
esac
vendor=vendor/t3-$channel
output() { [ -z "${GITHUB_OUTPUT:-}" ] || printf '%s=%s\n' "$1" "$2" >> "$GITHUB_OUTPUT"; }

[ "$(git branch --show-current)" = "$branch" ] || { echo "switch to $branch first" >&2; exit 1; }
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "commit or stash your changes first" >&2; exit 1; }
# The Release workflow moves these branches, so a clone is usually behind. It sets them up itself.
if [ -z "${GITHUB_ACTIONS:-}" ] && git remote get-url origin >/dev/null 2>&1; then
  git fetch -q origin
  for name in main nightly vendor/t3-stable vendor/t3-nightly; do
    git rev-parse -q --verify "origin/$name" >/dev/null || continue
    if ! git rev-parse -q --verify "refs/heads/$name" >/dev/null; then git branch -q "$name" "origin/$name"
    elif git merge-base --is-ancestor "origin/$name" "$name"; then :
    elif ! git merge-base --is-ancestor "$name" "origin/$name"; then
      echo "your $name and origin/$name both have commits the other lacks. Merge or reset it first" >&2; exit 1
    elif [ "$name" = "$branch" ]; then git merge -q --ff-only "origin/$name"
    else git fetch -q . "origin/$name:$name"; fi
  done
fi
# Published releases only: a tag can exist hours before its desktop app does.
[ -n "$tag" ] || tag=$(gh api "repos/pingdotgg/t3code/releases?per_page=100" --jq "[.[] | select(.draft | not) | $filter][0].tag_name // empty")
if [ -z "$tag" ] && [ "$channel" = stable ]; then tag=$(gh api repos/pingdotgg/t3code/releases/latest --jq .tag_name); fi
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-nightly\.[0-9]+\.[0-9]+)?$ ]] || { echo "unexpected tag: $tag" >&2; exit 1; }
output tag "$tag"

# Nightly carries everything main has.
start=$(git rev-parse HEAD)
merge() { # ref message
  git merge --no-ff --no-edit -m "$2" "$1" >/dev/null 2>&1 && return
  git rev-parse -q --verify MERGE_HEAD >/dev/null || { echo "git could not start the merge of $1" >&2; exit 1; }
  local file dir
  dir=$(mktemp -d)
  while IFS= read -r file; do
    case $file in
      # The newer T3 Code's for now. The install at the end adds what our package.json files ask for.
      pnpm-lock.yaml)
        if [ "$1" = main ]; then git checkout -q --ours "$file"; else git checkout -q --theirs "$file"; fi
        git add "$file" ;;
      apps/web/src/i18n/translations/*.json)
        for stage in 1 2 3; do git show ":$stage:$file" > "$dir/$stage" 2>/dev/null || echo '{}' > "$dir/$stage"; done
        node starcode/tools/merge-catalog.mjs "$dir/1" "$dir/2" "$dir/3" > "$file"; git add "$file" ;;
    esac
  done < <(git diff --name-only --diff-filter=U)
  rm -rf "${dir:?}"
  local left
  left=$(git diff --name-only --diff-filter=U)
  if [ -n "$left" ]; then
    printf 'Merging %s needs a person. Conflicts in:\n%s\n' "$1" "$left"
    output conflicts "$(tr '\n' ' ' <<< "$left")"
    echo 'Fix them, then commit and run this again.'
    exit 3
  fi
  git commit -qm "$2"
}
if [ "$channel" = nightly ]; then merge main 'chore: merge main into nightly'; fi

# A new vendor commit when the release is new, or for nightly when a stable release came after the
# last one: it then builds on both, so git compares with the right one.
vendored=$(git log -1 --format=%s "$vendor")
if [ "$vendored" != "T3 Code $tag" ] || { [ "$channel" = nightly ] && ! git merge-base --is-ancestor vendor/t3-stable "$vendor"; }; then
  git fetch -q --depth=1 --no-tags "$upstream" "refs/tags/$tag"
  source_commit=$(git rev-parse 'FETCH_HEAD^{commit}')
  tree=$(starcode/tools/vendor-tree.sh "$source_commit")
  parents=(-p "$vendor")
  git merge-base --is-ancestor "vendor/t3-$other" "$vendor" || parents+=(-p "vendor/t3-$other")
  commit=$(git commit-tree "$tree" "${parents[@]}" -m "T3 Code $tag

Source: https://github.com/pingdotgg/t3code/tree/$source_commit
By Theo Browne, Julius Marminge and the T3 Code contributors. MIT licensed.
Only the parts the web interface needs are kept.")
  # Folders we have never seen are new T3 apps or tools. Say so, or they pile up unnoticed.
  folders() { git ls-tree -d --name-only "$1" . apps/ native/ infra/ | LC_ALL=C sort; }
  new=$(LC_ALL=C comm -13 <(folders "$vendor") <(folders "$commit") || true)
  [ -z "$new" ] || printf 'New in T3 Code, add to vendor-drop.txt if the web interface does not need it:\n%s\n' "$new"
  git update-ref "refs/heads/$vendor" "$commit"
fi
# A stable release continues from the nightlies before it, whose conflicts `nightly` has settled.
if [ "$channel" = stable ] && ! git merge-base --is-ancestor "$vendor" HEAD; then merge nightly 'chore: merge nightly into main'; fi
if ! git merge-base --is-ancestor "$vendor" HEAD; then merge "$vendor" "chore: update to T3 Code $tag"; fi

if [ -z "$merge_only" ]; then
  vp install --no-frozen-lockfile >/dev/null
  (cd apps/web && node_modules/.bin/gt generate >/dev/null)
  node_modules/.bin/vp fmt apps/web/src/i18n/translations >/dev/null
  git add pnpm-lock.yaml apps/web/src/i18n/translations
  git diff --cached --quiet || git commit -qm 'chore: regenerate the lock file and message catalogs'
fi
if [ "$(git rev-parse HEAD)" = "$start" ]; then echo "Already on T3 Code $tag."; output changed false
else echo "$branch is on T3 Code $tag."; output changed true
fi
