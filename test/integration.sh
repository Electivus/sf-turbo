#!/usr/bin/env bash
# End-to-end check against a real @salesforce/cli install (used by CI on Linux, macOS and Windows/Git Bash).
# Expects `sf` and `node` on PATH. Installs sf-turbo into a throwaway HOME.
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work="$(mktemp -d)"
export HOME="$work/home"
mkdir -p "$HOME"
export SF_TURBO_HOME="$HOME/.sf-turbo"

bash "$repo/install.sh"
grep -qF '.sf-turbo/sf-turbo.sh' "$HOME/.bashrc"

# shellcheck source=/dev/null
. "$SF_TURBO_HOME/sf-turbo.sh"

status="$(sf-turbo status)"
echo "$status"
case "$status" in
*"sf-turbo: ON"*) ;;
*) echo "::error::sf-turbo did not recognise the sf install" && exit 1 ;;
esac

[ "$(type -t sf)" = function ] || { echo "::error::sf is not the sf-turbo function"; exit 1; }

turbo="$(sf --version)"
plain="$(command sf --version)"
echo "turbo: $turbo"
echo "plain: $plain"
[ "${turbo%% *}" = "${plain%% *}" ] || { echo "::error::sf-turbo runs a different CLI version than plain sf"; exit 1; }

sf config list --json >/dev/null

# exit codes pass through
set +e
sf this-command-does-not-exist >/dev/null 2>&1
rc_turbo=$?
command sf this-command-does-not-exist >/dev/null 2>&1
rc_plain=$?
set -e
[ "$rc_turbo" = "$rc_plain" ] || { echo "::error::exit code differs (turbo $rc_turbo, plain $rc_plain)"; exit 1; }

# --dev-debug must bring logging back
lines="$(sf config list --dev-debug 2>&1 | wc -l)"
[ "$lines" -gt 20 ] || { echo "::error::--dev-debug produced no debug output ($lines lines)"; exit 1; }

# compile cache gets populated (Node >= 22.1)
if [ -n "${SF_TURBO_COMPILE_CACHE:-}" ]; then
  n="$(find "$HOME/.cache/sf-turbo/node-compile-cache" -type f | wc -l)"
  echo "compile cache entries: $n"
  [ "$n" -gt 100 ] || { echo "::error::compile cache is not being written"; exit 1; }
fi

sf-turbo doctor
sf-turbo bench 3 --version
