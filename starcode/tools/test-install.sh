#!/usr/bin/env bash
# Runs install.sh and install.ps1 against made-up releases on a local web server.
#   starcode/tools/test-install.sh                     both steps, on Linux
#   starcode/tools/test-install.sh --make-site <dir>   only make the releases (Linux)
#   starcode/tools/test-install.sh --site <dir>        only test, on Linux, macOS or Windows
# Needs python3. Set PWSH to the PowerShell to test with; without one install.ps1 is skipped.
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d); mkdir "$tmp/user"
server=
trap '[ -z "$server" ] || { kill $server; wait $server || true; } 2>/dev/null; rm -rf "${tmp:?}" || true' EXIT

release() { # channel version t3-version
  mkdir -p "$tmp/dist"; echo "<html>$2" > "$tmp/dist/index.html"
  printf '{"version":"%s","channel":"%s","t3Version":"%s"}\n' "$2" "$1" "$3" > "$tmp/dist/starcode.json"
  "$repo/starcode/tools/package.sh" "$tmp/dist" "$site/v$2" >> "$site/builds.txt"
}
make_site() {
  mkdir -p "$site"
  printf '# channel\tversion\tt3Version\ttar.gz\tzip\n' > "$site/builds.txt"
  release stable 0.1.18-starcode.1 0.1.18
  release stable 0.1.18-starcode.10 0.1.18
  release stable 0.1.18-starcode.9 0.1.18
  release stable 0.1.19-starcode.1 0.1.19
  release nightly 0.1.19-nightly.20261230.7045-starcode.1 0.1.19-nightly.20261230.7045
  release nightly 0.1.19-nightly.20261231.7085-starcode.1 0.1.19-nightly.20261231.7085
}
site=$tmp/site
case ${1:-} in
  --make-site) site=$2; make_site; exit ;;
  --site) cp -R "$2" "$site" ;;
  '') make_site ;;
  *) sed -n '2,6s/^# \{0,1\}//p' "$0"; exit 1 ;;
esac

python=python3; "$python" -c '' 2>/dev/null || python=python
port=$("$python" -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
(cd "$site" && exec "$python" -m http.server "$port" --bind 127.0.0.1) >/dev/null 2>&1 & server=$!
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -fs -o /dev/null "http://127.0.0.1:$port/builds.txt" && break; sleep 1; done
export HOME=$tmp/user STARCODE_FEED_URL=http://127.0.0.1:$port/builds.txt STARCODE_DOWNLOAD_BASE=http://127.0.0.1:$port
unset STARCODE_HOME
windows=; case $(uname -s) in MINGW* | MSYS*) windows=1 ;; esac
# The long form on Windows: its temporary folder often has a short name such as RUNNER~1.
native() { if [ -n "$windows" ]; then cygpath -wl "$1"; else (cd "$(dirname "$1")" && echo "$(pwd -P)/$(basename "$1")"); fi; }
stamp() { "$python" -c 'import os,sys; s=os.stat(sys.argv[1]); print(s.st_mtime_ns, s.st_size)' "$(native "$1")"; }

pass=0
ok() { pass=$((pass + 1)); echo "  ok $1"; }
bad() { echo "  FAILED $1"; echo "${out:-}"; exit 1; }
has() { [[ $out == *"$2"* ]] && ok "$1" || bad "$1 (wanted: $2)"; }
is() { [ "$(sed 's/.*"version":"\([^"]*\)".*/\1/' "$app/starcode.json")" = "$2" ] && ok "$1" || { cat "$app/starcode.json"; bad "$1 (wanted $2)"; }; }
fails() { local what=$1 t3=$2; shift 2; if out=$(STARCODE_T3_VERSION=$t3 "$@" 2>&1); then bad "$what: should fail"; fi; }
run() { local t3=$1; shift; out=$(STARCODE_T3_VERSION=$t3 "$@" 2>&1) || bad "$*"; }

suite() { # uses: installer, cli, app, root, c (channel flag), v (version flag)
  run 0.1.18 "${installer[@]}"; is 'installs the newest build that fits the app' 0.1.18-starcode.10
  has 'says what to do next' 'Trust and Use'; has 'shows the folder' "$(native "$app")"
  before=$(stamp "$app/index.html")
  run 0.1.18 "${cli[@]}" update; has 'does nothing when up to date' 'already installed'
  has 'tells the app so' 'starcode: up-to-date'; [ -s "$app/LICENSE" ] && ok 'keeps the license with the build' || bad license
  [ "$before" = "$(stamp "$app/index.html")" ] && ok 'leaves the files alone when up to date' || bad mtime
  sleep 1; mkdir "$root/.work.dead"
  run 0.1.19 "${cli[@]}" update; is 'updates with the app' 0.1.19-starcode.1
  [ "$before" != "$(stamp "$app/index.html")" ] && ok 'gives index.html a new time' || bad mtime
  run 0.1.19 "${cli[@]}" status; has 'status shows the rollback build' 'Rollback to:  0.1.18-starcode.10'
  run 0.1.19 "${cli[@]}" rollback; is 'rolls back' 0.1.18-starcode.10
  run 0.1.19 "${cli[@]}" rollback; is 'undoes the rollback' 0.1.19-starcode.1
  run 0.1.19-nightly.20261230.7050 "${cli[@]}" update "$c" nightly; is 'nightly: not newer than the app' 0.1.19-nightly.20261230.7045-starcode.1
  run 0.1.19 "${cli[@]}" rollback; is 'rolls back to the other channel' 0.1.19-starcode.1
  run 0.1.19 "${cli[@]}" update; is 'stays on the channel it rolled back to' 0.1.19-starcode.1
  has 'calls it the newest for the app' 'newest build for your T3 Code (0.1.19)'
  run 0.1.19-nightly.20261230.7050 "${cli[@]}" update; is 'keeps the channel when the app has another' 0.1.19-starcode.1
  has 'says that the channels differ' 'Your T3 Code is 0.1.19-nightly.20261230.7050, but Starcode follows the stable channel'
  has 'does not call it the newest for the app' 'It is the newest stable build.'
  run 0.1.19-nightly.20261230.7050 "${cli[@]}" update "$c" nightly; is 'switches channel' 0.1.19-nightly.20261230.7045-starcode.1
  run 0.1.19-nightly.20270101.7100 "${cli[@]}" update; is 'remembers the channel' 0.1.19-nightly.20261231.7085-starcode.1
  run 0.1.19-nightly.20261229.7000 "${cli[@]}" update; has 'says when the app is too old' 'update T3 Code too'
  run 0.1.19-nightly.20261229.7000 "${cli[@]}" update; [[ $out != *newest* ]] && ok 'does not call a too new build the newest' || bad newest
  run 0.1.18 "${cli[@]}" update "$v" v0.1.18-starcode.9; is 'installs a named version' 0.1.18-starcode.9
  [ "$(tr -d "\r\n" < "$root/channel")" = stable ] && ok 'takes the channel of a named version' || bad channel
  fails 'unknown version' 0.1.18 "${cli[@]}" update "$v" 9.9.9; has 'explains an unknown version' '9.9.9 is not published'
  fails 'unknown channel' 0.1.18 "${cli[@]}" update "$c" beta; has 'explains an unknown channel' 'starcode: error: the channel must be'
  for f in "$site"/v0.1.19-starcode.1/starcode-*; do cp "$f" "$f.good"; echo x >> "$f"; done
  fails 'changed download' 0.1.19 "${cli[@]}" update; has 'refuses a changed download' 'starcode: error: the download does not match'
  is 'keeps the old build after a refusal' 0.1.18-starcode.9
  for f in "$site"/v0.1.19-starcode.1/starcode-*.good; do mv "$f" "${f%.good}"; done
  STARCODE_FEED_URL=http://127.0.0.1:1/x fails 'no connection' 0.1.19 "${cli[@]}" update; has 'explains no connection' 'starcode: error: could not reach'
  [ -z "$(find "$root" -maxdepth 1 \( -name '.work*' -o -name .lock -o -name .old \))" ] && ok 'leaves nothing behind' || bad leftovers
  touch "$root/mine"
  run 0.1.19 "${cli[@]}" uninstall
  [ "$(ls -A "$root")" = mine ] && ok 'uninstall removes only its own files' || bad uninstall
  rm "$root/mine"
}

if [ -z "$windows" ]; then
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
fi

pwsh=$(command -v "${PWSH:-pwsh}" || true)
if [ -n "$pwsh" ]; then
  echo install.ps1
  mkdir "$tmp/local"; LOCALAPPDATA=$(native "$tmp/local"); export LOCALAPPDATA
  root=$tmp/local/Starcode app=$root/app c=-Channel v=-Version
  ps1=$(native "$repo/install.ps1") run_file=("$pwsh" -NoProfile)
  [ -z "$windows" ] || run_file+=(-ExecutionPolicy Bypass)
  installer=("${run_file[@]}" -File "$ps1") cli=("${run_file[@]}" -File "$LOCALAPPDATA/Starcode/starcode.ps1")
  run 0.1.18 "$pwsh" -NoProfile -Command "Get-Content -Raw '$ps1' | Invoke-Expression; 'still open'"
  is 'pasted into a window' 0.1.18-starcode.10; has 'does not close the window' 'still open'
  run 0.1.18 "${cli[@]}" uninstall
  suite
  if [ -n "$windows" ]; then
    # What people type, from Windows PowerShell and from PowerShell 7.
    for shell in powershell pwsh; do
      run 0.1.18 "${installer[@]}"
      run 0.1.19 "$shell" -NoProfile -Command '& "$env:LOCALAPPDATA\Starcode\starcode.cmd" update; exit $LASTEXITCODE'
      is "starcode.cmd works from $shell" 0.1.19-starcode.1
      run 0.1.19 "${cli[@]}" uninstall
    done
  fi
else echo 'install.ps1 skipped: no pwsh'; fi
echo "$pass checks passed"
