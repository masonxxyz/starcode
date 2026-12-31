#!/usr/bin/env bash
# Opens an issue from a workflow, or updates the one the workflow already opened.
#   report-issue.sh <title> <body>
set -euo pipefail
export GH_REPO=$GITHUB_REPOSITORY
# Exact title and our own bot only, so it never overwrites what a person wrote.
number=$(TITLE=$1 gh issue list --state open --app github-actions --limit 200 --json number,title \
  --jq '[.[] | select(.title == env.TITLE)][0].number // empty')
if [ -n "$number" ]; then gh issue edit "$number" --body "$2"; else gh issue create --title "$1" --body "$2"; fi
