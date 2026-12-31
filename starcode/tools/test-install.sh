#!/usr/bin/env bash
# Runs install.sh and install.ps1 against made-up releases on a local web server.
#   starcode/tools/test-install.sh          (needs python3; tests install.ps1 if pwsh is there)
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d); mkdir "$tmp/site" "$tmp/user"
port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
python3 -m http.server "$port" --bind 127.0.0.1 --directory "$tmp/site" >/dev/null 2>&1 & server=$!
trap 'kill $server; rm -rf "${tmp:?}"' EXIT
export HOME=$tmp/user STARCODE_FEED_URL=http://127.0.0.1:$port/builds.txt STARCODE_DOWNLOAD_BASE=http://127.0.0.1:$port
unset STARCODE_HOME

"$repo/starcode/tools/package.sh" --help >/dev/null
release() { # channel version t3-version
  mkdir -p "$tmp/dist"; echo "<html>$2" > "$tmp/dist/index.html"
  printf '{"version":"%s","channel":"%s","t3Version":"%s"}\n' "$2" "$1" "$3" > "$tmp/dist/starcode.json"
  "$repo/starcode/tools/package.sh" "$tmp/dist" "$tmp/site/v$2" >> "$tmp/site/builds.txt"
}
printf '# channel\tversion\tt3Version\ttar.gz\tzip\n' > "$tmp/site/builds.txt"
release stable 0.1.18-starcode.1 0.1.18
release stable 0.1.18-starcode.10 0.1.18
release stable 0.1.18-starcode.9 0.1.18
release stable 0.1.19-starcode.1 0.1.19
release nightly 0.1.19-nightly.20261230.7045-starcode.1 0.1.19-nightly.20261230.7045
release nightly 0.1.19-nightly.20261231.7085-starcode.1 0.1.19-nightly.20261231.7085

pass=0
ok() { pass=$((pass + 1)); echo "  ok $1"; }
bad() { echo "  FAILED $1"; echo "${out:-}"; exit 1; }
has() { [[ $out == *"$2"* ]] && ok "$1" || bad "$1 (wanted: $2)"; }
is() { [ "$(sed 's/.*"version":"\([^"]*\)".*/\1/' "$app/starcode.json")" = "$2" ] && ok "$1" || { cat "$app/starcode.json"; bad "$1 (wanted $2)"; }; }
fails() { local what=$1 t3=$2; shift 2; if out=$(STARCODE_T3_VERSION=$t3 "$@" 2>&1); then bad "$what: should fail"; fi; }
run() { local t3=$1; shift; out=$(STARCODE_T3_VERSION=$t3 "$@" 2>&1) || bad "$*"; }

suite() { # uses: installer, cli, app, root, c (channel flag), v (version flag)
  run 0.1.18 "${installer[@]}"; is 'installs the newest build that fits the app' 0.1.18-starcode.10
  has 'says what to do next' 'Trust and Use'; has 'shows the folder' "$app"
  before=$(stat -c %Y.%s "$app/index.html")
  run 0.1.18 "${cli[@]}" update; has 'does nothing when up to date' 'already installed'
  [ "$before" = "$(stat -c %Y.%s "$app/index.html")" ] && ok 'leaves the files alone when up to date' || bad mtime
  sleep 1
  run 0.1.19 "${cli[@]}" update; is 'updates with the app' 0.1.19-starcode.1
  [ "$before" != "$(stat -c %Y.%s "$app/index.html")" ] && ok 'gives index.html a new time' || bad mtime
  run 0.1.19 "${cli[@]}" status; has 'status shows the rollback build' 'Rollback to:  0.1.18-starcode.10'
  run 0.1.19 "${cli[@]}" rollback; is 'rolls back' 0.1.18-starcode.10
  run 0.1.19 "${cli[@]}" rollback; is 'undoes the rollback' 0.1.19-starcode.1
  run 0.1.19-nightly.20261230.7050 "${cli[@]}" update "$c" nightly; is 'nightly: not newer than the app' 0.1.19-nightly.20261230.7045-starcode.1
  run 0.1.19-nightly.20270101.7100 "${cli[@]}" update; is 'remembers the channel' 0.1.19-nightly.20261231.7085-starcode.1
  run 0.1.19-nightly.20261229.7000 "${cli[@]}" update; has 'says when the app is too old' 'update T3 Code too'
  run 0.1.18 "${cli[@]}" update "$v" v0.1.18-starcode.9; is 'installs a named version' 0.1.18-starcode.9
  [ "$(cat "$root/channel")" = stable ] && ok 'takes the channel of a named version' || bad channel
  fails 'unknown version' 0.1.18 "${cli[@]}" update "$v" 9.9.9; has 'explains an unknown version' 'starcode: error: no 9.9.9 build'
  fails 'unknown channel' 0.1.18 "${cli[@]}" update "$c" beta; has 'explains an unknown channel' 'starcode: error: the channel must be'
  for f in "$tmp"/site/v0.1.19-starcode.1/starcode-*; do cp "$f" "$f.good"; echo x >> "$f"; done
  fails 'changed download' 0.1.19 "${cli[@]}" update; has 'refuses a changed download' 'starcode: error: the download does not match'
  is 'keeps the old build after a refusal' 0.1.18-starcode.9
  for f in "$tmp"/site/v0.1.19-starcode.1/starcode-*.good; do mv "$f" "${f%.good}"; done
  STARCODE_FEED_URL=http://127.0.0.1:1/x fails 'no connection' 0.1.19 "${cli[@]}" update; has 'explains no connection' 'starcode: error: could not reach'
  [ -z "$(find "$root" -maxdepth 1 \( -name '.work*' -o -name .lock -o -name .old \))" ] && ok 'leaves nothing behind' || bad leftovers
  touch "$root/mine"
  run 0.1.19 "${cli[@]}" uninstall
  [ "$(ls -A "$root")" = mine ] && ok 'uninstall removes only its own files' || bad uninstall
  rm "$root/mine"
}

echo install.sh
root=$HOME/.starcode app=$root/app c=--channel v=--version installer=(sh "$repo/install.sh") cli=("$root/bin/starcode")
mkdir -p "$HOME/.local/bin"
run 0.1.19-nightly.20261231.7085 sh -c "cat '$repo/install.sh' | sh"; is 'piped into sh, follows a nightly app' 0.1.19-nightly.20261231.7085-starcode.1
[ "$(readlink "$HOME/.local/bin/starcode")" = "$root/bin/starcode" ] && ok 'adds a link' || bad link
mkdir "$root/.lock"; echo $$ > "$root/.lock/pid"
fails 'locked' 0.1.19 "${cli[@]}" update; has 'one update at a time' 'another Starcode update is running'
echo 99999999 > "$root/.lock/pid"
run 0.1.19 "${cli[@]}" update; ok 'ignores the lock of a dead process'
run 0.1.19 "${cli[@]}" uninstall; [ ! -e "$root" ] && [ ! -L "$HOME/.local/bin/starcode" ] && ok 'uninstalls fully' || bad uninstall
suite

pwsh=${PWSH:-$(command -v pwsh || true)}
if [ -n "$pwsh" ]; then
  echo install.ps1
  export LOCALAPPDATA=$tmp/local; mkdir "$LOCALAPPDATA"
  root=$LOCALAPPDATA/Starcode app=$root/app c=-Channel v=-Version
  installer=("$pwsh" -NoProfile -File "$repo/install.ps1") cli=("$pwsh" -NoProfile -File "$root/starcode.ps1")
  run 0.1.18 "$pwsh" -NoProfile -Command "Get-Content -Raw '$repo/install.ps1' | Invoke-Expression; 'still open'"
  is 'pasted into a window' 0.1.18-starcode.10; has 'does not close the window' 'still open'
  run 0.1.18 "${cli[@]}" uninstall
  suite
else echo 'install.ps1 skipped: no pwsh'; fi
echo "$pass checks passed"
