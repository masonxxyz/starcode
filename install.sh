#!/bin/sh
# Starcode for macOS and Linux: https://github.com/masonxxyz/starcode
#
#   curl -fsSL https://raw.githubusercontent.com/masonxxyz/starcode/main/install.sh | sh
#
# This one file is both the installer and the `starcode` command it leaves in
# ~/.starcode/bin. It writes to ~/.starcode and adds one link in ~/.local/bin if
# that folder exists. It never edits T3 Code, its data, or your shell profile.
set -eu

REPO=masonxxyz/starcode
HOME_DIR=${STARCODE_HOME:-$HOME/.starcode}
# Both can be pointed at a local copy, for tests and mirrors.
FEED_URL=${STARCODE_FEED_URL:-https://raw.githubusercontent.com/$REPO/channels/builds.txt}
DOWNLOAD_BASE=${STARCODE_DOWNLOAD_BASE:-https://github.com/$REPO/releases/download}
TAB=$(printf '\t')
WORK=
LOCKED=

say() { printf '%s\n' "$*" || true; }
# The app runs this command and reads both prefixes: steps show as progress, errors as the reason.
step() { printf 'starcode: %s\n' "$*"; }
die() { printf 'starcode: error: %s\n' "$*" >&2; exit 1; }

cleanup() {
  [ -z "$WORK" ] || rm -rf "${WORK:?}"
  [ -z "$LOCKED" ] || rm -rf "${HOME_DIR:?}/.lock"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

usage() {
  cat <<'USAGE'
Starcode, an unofficial frontend for T3 Code.

  starcode update [--channel stable|nightly] [--version <version>] [--force]
                      Install the newest build that fits your T3 Code app
  starcode status     Show the installed build and where it is
  starcode rollback   Go back to the build before the last update
  starcode path       Print the folder to give to T3 Code
  starcode uninstall  Remove Starcode from this computer
USAGE
}

fetch() { # url file
  curl -fsSL --proto '=https,http,file' --retry 2 --connect-timeout 15 -o "$2" "$1"
}

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1"
  else openssl dgst -sha256 -r "$1"
  fi | cut -d' ' -f1
}

lock() {
  mkdir -p "$HOME_DIR"
  if ! mkdir "$HOME_DIR/.lock" 2>/dev/null; then
    pid=$(cat "$HOME_DIR/.lock/pid" 2>/dev/null || true)
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      die "another Starcode update is running (process $pid)"
    fi
    # The process that held it is gone.
    rm -rf "${HOME_DIR:?}/.lock"
    mkdir "$HOME_DIR/.lock" 2>/dev/null || die "another Starcode update is running"
  fi
  LOCKED=1
  echo $$ > "$HOME_DIR/.lock/pid"
  # Left by a run that was killed halfway.
  rm -rf "${HOME_DIR:?}"/.work.*
}

# One value of the flat JSON file each build carries.
build_field() { # folder key
  sed -n 's/.*"'"$2"'"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$1/starcode.json" 2>/dev/null | head -n 1
}

# Versions of the T3 Code desktop apps on this computer, one per line.
t3_versions() {
  if [ -n "${STARCODE_T3_VERSION:-}" ]; then say "$STARCODE_T3_VERSION"; return; fi
  if [ "$(uname -s)" = Darwin ]; then
    for app in "/Applications/T3 Code"*.app "$HOME/Applications/T3 Code"*.app; do
      [ -d "$app" ] || continue
      /usr/bin/defaults read "$app/Contents/Info" CFBundleShortVersionString 2>/dev/null || true
    done
  elif command -v dpkg-query >/dev/null 2>&1; then
    # shellcheck disable=SC2016 # dpkg-query expands these, not the shell
    dpkg-query -W -f='${db:Status-Abbrev} ${Version}\n' t3code 2>/dev/null |
      sed -n 's/^ii *//p' | sed 's/~/-/' || true
  fi
}

# Why t3_versions can come back empty.
not_found() {
  if [ "$(uname -s)" = Darwin ]; then say "it is not in /Applications or ~/Applications"
  else say "only the .deb is visible on Linux"
  fi
}

# Picks a line of builds.txt: the newest of the channel that is not newer than T3 Code itself.
# If every build is newer, the oldest one is the closest fit. Prints "fit|ahead <line>".
choose_build() { # file channel t3-version wanted-version
  awk -F'\t' -v channel="$2" -v t3="$3" -v wanted="$4" '
    # A key that sorts as text: numbers padded, and a release after its own nightlies.
    function key(v,   p, n, core, rest, rev) {
      rev = 0
      if (match(v, /-starcode\.[0-9]+$/)) { rev = substr(v, RSTART + 10); v = substr(v, 1, RSTART - 1) }
      n = index(v, "-"); rest = ""
      if (n) { rest = substr(v, n + 1); v = substr(v, 1, n - 1) }
      split(v, core, ".")
      n = split(rest, p, ".")
      return sprintf("%06d%06d%06d%d%010d%010d%06d", core[1], core[2], core[3], rest == "" ? 1 : 0, p[2], p[3], rev)
    }
    BEGIN { limit = t3 == "" ? "" : key(t3 "-starcode.999999") }
    /^#/ || NF < 5 { next }
    wanted != "" { if ($2 == wanted) { print "fit\t" $0; found = 1; exit } next }
    $1 != channel { next }
    {
      k = key($2)
      if (limit == "" || k <= limit) { if (best == "" || k > best) { best = k; line = $0 } }
      else if (low == "" || k < low) { low = k; next_line = $0 }
    }
    END {
      if (found || wanted != "") exit
      if (line != "") print "fit\t" line
      else if (next_line != "") print "ahead\t" next_line
    }' "$1"
}

in_channel() { # channel, versions on stdin: keeps the newest of that channel
  if [ "$1" = nightly ]; then grep -- '-nightly\.' || true; else grep -v -- '-' || true; fi |
    sort -t. -k1,1n -k2,2n -k3,3n -k4,4n -k5,5n | tail -n 1
}

# Puts $1 in place of the current build. Both are on one disk, so each move is instant, and
# T3 Code reloads its window once the new index.html is there. The folder stays a real one:
# T3 Code trusts the folder you chose, and would refuse a link that starts pointing elsewhere.
swap_in() {
  # The reload can close the terminal this runs in. Finish anyway.
  trap '' HUP PIPE
  touch "$1/index.html"
  rm -rf "${HOME_DIR:?}/.old"
  [ ! -d "$HOME_DIR/app" ] || mv "$HOME_DIR/app" "$HOME_DIR/.old"
  if ! mv "$1" "$HOME_DIR/app"; then
    [ ! -d "$HOME_DIR/.old" ] || mv "$HOME_DIR/.old" "$HOME_DIR/app"
    die "could not put the new build in $HOME_DIR"
  fi
  if [ -d "$HOME_DIR/.old" ]; then
    rm -rf "${HOME_DIR:?}/previous"
    mv "$HOME_DIR/.old" "$HOME_DIR/previous"
  fi
}

app_path() { (cd "$HOME_DIR/app" 2>/dev/null && pwd -P) || die "Starcode is not installed"; }

next_steps() {
  path=$(app_path)
  copied=
  if [ -t 1 ]; then
    if command -v pbcopy >/dev/null 2>&1; then printf %s "$path" | pbcopy && copied=1
    elif [ -n "${WAYLAND_DISPLAY:-}" ] && command -v wl-copy >/dev/null 2>&1; then printf %s "$path" | wl-copy && copied=1
    elif [ -n "${DISPLAY:-}" ] && command -v xclip >/dev/null 2>&1; then printf %s "$path" | xclip -selection clipboard && copied=1
    fi
  fi
  alt=' (press Alt to see the menu)'
  [ "$(uname -s)" != Darwin ] || alt=
  say ""
  say "One last step, only this once. In the T3 Code desktop app:"
  say "  1. Open the View menu and choose Use Custom Frontend...$alt"
  say "  2. Paste this folder${copied:+ (it is on your clipboard)}:"
  say ""
  say "     $path"
  say ""
  say "  3. Choose Trust and Use."
  say ""
  say "Starcode then tells you in the app when there is an update."
  say "To go back at any time: View > Restore Bundled Frontend."
  say "To update, roll back or remove it from a terminal: $HOME_DIR/bin/starcode help"
}

install_build() {
  first_install=$1; shift
  channel='' wanted='' force=''
  while [ $# -gt 0 ]; do
    case $1 in
      --channel) [ $# -gt 1 ] || die "--channel needs a value"; channel=$2; shift ;;
      --channel=*) channel=${1#*=} ;;
      --version) [ $# -gt 1 ] || die "--version needs a value"; wanted=$2; shift ;;
      --version=*) wanted=${1#*=} ;;
      --force) force=1 ;;
      *) die "unknown option: $1" ;;
    esac
    shift
  done
  wanted=${wanted#v}
  command -v curl >/dev/null 2>&1 || die "curl is required"
  if [ "$first_install" = 1 ] && grep -qi microsoft /proc/version 2>/dev/null; then
    say "Note: this is WSL. If your T3 Code app runs on Windows, use the PowerShell command from the README instead."
  fi

  versions=$(t3_versions)
  asked=$channel
  if [ -z "$channel" ]; then channel=$(cat "$HOME_DIR/channel" 2>/dev/null || true); fi
  if [ -z "$channel" ]; then
    # Follow the app that is installed. With both, or none we can see, stable is the safe pick.
    channel=stable
    if [ -n "$(say "$versions" | in_channel nightly)" ] && [ -z "$(say "$versions" | in_channel stable)" ]; then
      channel=nightly
    elif [ -n "$(say "$versions" | in_channel nightly)" ]; then
      say "You have both T3 Code and T3 Code Nightly. They share one Starcode, which now follows T3 Code."
      say "To follow T3 Code Nightly instead: $HOME_DIR/bin/starcode update --channel nightly"
    elif [ -z "$versions" ]; then
      say "Could not see which T3 Code you have ($(not_found)), so this takes the stable channel."
      say "For T3 Code Nightly, run this afterwards: $HOME_DIR/bin/starcode update --channel nightly"
    fi
  fi
  case $channel in stable | nightly) ;; *) die "the channel must be stable or nightly" ;; esac
  t3=$(say "$versions" | in_channel "$channel")
  if [ -n "$versions" ] && [ -z "$t3$asked$wanted" ]; then
    other=nightly; [ "$channel" = stable ] || other=stable
    say "Your T3 Code is $(say "$versions" | in_channel "$other"), but Starcode follows the $channel channel."
    say "To follow your app: $HOME_DIR/bin/starcode update --channel $other"
  fi

  lock
  WORK=$(mktemp -d "$HOME_DIR/.work.XXXXXX")
  fetch "$FEED_URL" "$WORK/builds.txt" || die "could not reach the list of builds. Check your connection and try again"
  picked=$(choose_build "$WORK/builds.txt" "$channel" "$t3" "$wanted")
  [ -n "$picked" ] || die "Starcode ${wanted:-for the $channel channel} is not published. See https://github.com/masonxxyz/starcode/releases"
  fit=${picked%%"$TAB"*}
  IFS=$TAB read -r channel version built_for sum _ <<LINE
${picked#*"$TAB"}
LINE
  # These end up in a URL and in file names, so accept only the exact shapes we publish.
  say "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-nightly\.[0-9]+\.[0-9]+)?-starcode\.[0-9]+$' || die "the list of builds is damaged"
  say "$sum" | grep -Eq '^[0-9a-f]{64}$' || die "the list of builds is damaged"

  if [ "$fit" = ahead ]; then
    say "Your T3 Code app is $t3. The oldest $channel Starcode build is made for $built_for, so update T3 Code too."
  fi
  current=$(build_field "$HOME_DIR/app" version)
  if [ "$current" = "$version" ] && [ -z "$force" ]; then
    say "$channel" > "$HOME_DIR/channel"
    step "up-to-date" # the app looks for this exact line
    newest=
    if [ "$fit" = fit ] && [ -z "$wanted" ]; then
      newest=" It is the newest ${t3:+build for your T3 Code ($t3)}"
      [ -n "$t3" ] || newest="$newest$channel build"
      newest="$newest."
    fi
    say "Starcode $version is already installed.$newest"
    [ "$first_install" = 0 ] || next_steps
    return
  fi

  step "Downloading $version for T3 Code $built_for"
  fetch "$DOWNLOAD_BASE/v$version/starcode-$version.tar.gz" "$WORK/build.tar.gz" || die "could not download Starcode $version"
  [ "$(sha256 "$WORK/build.tar.gz")" = "$sum" ] || die "the download does not match its checksum. Nothing was changed"
  step "Installing $version"
  mkdir "$WORK/new"
  tar -xzf "$WORK/build.tar.gz" -C "$WORK/new" || die "could not unpack the download"
  if [ ! -s "$WORK/new/app/index.html" ] || [ ! -s "$WORK/new/cli/starcode" ] ||
    [ "$(build_field "$WORK/new/app" version)" != "$version" ]; then
    die "the download is not a complete Starcode build. Nothing was changed"
  fi

  # The command first: if anything stops here, the old build still works with it.
  mkdir -p "$HOME_DIR/bin"
  cp "$WORK/new/cli/starcode" "$HOME_DIR/bin/.starcode.new"
  chmod 755 "$HOME_DIR/bin/.starcode.new"
  mv -f "$HOME_DIR/bin/.starcode.new" "$HOME_DIR/bin/starcode"
  say "$channel" > "$HOME_DIR/channel"
  link=$HOME/.local/bin/starcode
  if [ -z "${STARCODE_HOME:-}" ] && [ -d "$HOME/.local/bin" ] && { [ -L "$link" ] || [ ! -e "$link" ]; }; then
    ln -sf "$HOME_DIR/bin/starcode" "$link"
  fi
  swap_in "$WORK/new/app"
  if [ -n "$current" ]; then say "Updated Starcode from $current to $version."
  else say "Installed Starcode $version."
  fi
  if [ "$first_install" = 1 ]; then next_steps
  else say "T3 Code reloads its window by itself if it is using Starcode."
  fi
}

rollback() {
  [ -s "$HOME_DIR/previous/index.html" ] || die "there is no earlier build to go back to"
  lock
  WORK=$(mktemp -d "$HOME_DIR/.work.XXXXXX")
  mv "$HOME_DIR/previous" "$WORK/app"
  # The channel comes back too, or the next update would undo this.
  before=$(build_field "$WORK/app" channel)
  [ -z "$before" ] || say "$before" > "$HOME_DIR/channel"
  swap_in "$WORK/app"
  say "Back on Starcode $(build_field "$HOME_DIR/app" version). Run rollback again to undo."
}

status() {
  path=$(app_path)
  found=$(t3_versions | tr '\n' ' ')
  say "Starcode:     $(build_field "$path" version)"
  say "Made for:     T3 Code $(build_field "$path" t3Version)"
  say "Channel:      $(cat "$HOME_DIR/channel" 2>/dev/null || echo stable)"
  say "Your T3 Code: ${found:-not found ($(not_found))}"
  say "Folder:       $path"
  [ ! -d "$HOME_DIR/previous" ] || say "Rollback to:  $(build_field "$HOME_DIR/previous" version)"
}

uninstall() {
  [ -d "$HOME_DIR/app" ] || [ -d "$HOME_DIR/bin" ] || die "Starcode is not installed"
  lock
  link=$HOME/.local/bin/starcode
  if [ "$(readlink "$link" 2>/dev/null || true)" = "$HOME_DIR/bin/starcode" ]; then rm -f "$link"; fi
  # Only what we put there, in case the folder holds something else.
  for name in app previous .old bin channel .lock; do
    rm -rf "${HOME_DIR:?}/${name:?}"
  done
  LOCKED=
  rmdir "$HOME_DIR" 2>/dev/null || true
  say "Starcode is removed. In T3 Code, choose View > Restore Bundled Frontend."
}

main() {
  case $HOME_DIR in
    / | */../* | */..) die "STARCODE_HOME must be a folder of its own" ;;
    /*) ;;
    *) die "STARCODE_HOME must be an absolute path" ;;
  esac
  # Piped into sh there is no name to go by, so that means install.
  if [ $# -eq 0 ] && [ "${0##*/}" != starcode ]; then set -- install; fi
  case ${1:-help} in
    install) shift; install_build 1 "$@" ;;
    update) shift; install_build 0 "$@" ;;
    rollback) rollback ;;
    status) status ;;
    path) app_path ;;
    uninstall) uninstall ;;
    help | -h | --help) usage ;;
    --*) install_build 1 "$@" ;;
    *) usage >&2; die "unknown command: $1" ;;
  esac
}

# On the last line, so a download that stops halfway runs nothing.
main "$@"
