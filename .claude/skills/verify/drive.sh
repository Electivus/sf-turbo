#!/usr/bin/env bash
set -euo pipefail

case ${1:-} in
  bash|zsh) shell=$(type -P "$1") || { echo "$1 not found" >&2; exit 1; } ;;
  *) echo "usage: $0 bash|zsh < steps" >&2; exit 2 ;;
esac

repo=$(cd "$(dirname "$0")/../../.." && pwd)
proof=$(mktemp -d "/tmp/sf-turbo-verify.$1.XXXXXXXX")
echo "Evidence: $proof"
work="$proof/work"
trap 'echo "$?" > "$proof/driver.exit"; rm -rf "$work"' EXIT
mkdir -p "$work/home" "$work/tmp"
cd "$work"

clean=(env -i PATH="$PATH" HOME="$work/home" TMPDIR="$work/tmp" SHELL="$shell" TERM=dumb
  SF_AUTOUPDATE_DISABLE=true SF_DISABLE_AUTOUPDATE=true SF_DISABLE_TELEMETRY=true
  SF_SKIP_NEW_VERSION_CHECK=true REPO="$repo" PROOF="$proof")

cat > "$proof/steps"
cat > session <<'SESSION'
set -e
set +m
run() {
  local label=$1 rc=0
  shift
  printf '\n[%s] $' "$label"
  printf ' %q' "$@"
  printf '\n'
  "$@" > "$PROOF/$label.out" 2> "$PROOF/$label.err" || rc=$?
  cat "$PROOF/$label.out"
  cat "$PROOF/$label.err" >&2
  echo "$rc" > "$PROOF/$label.exit"
  echo "exit=$rc"
  return "$rc"
}

test -t 0
if [ -n "${ZSH_VERSION:-}" ]; then
  test "$(whence -w sf)" = 'sf: function'
else
  test "$(type -t sf)" = function
fi
run status sf-turbo status
grep -q '^sf-turbo: ON ' "$PROOF/status.out"
run turbo sf --version
run plain command sf --version
read -r turbo _ < "$PROOF/turbo.out"
read -r plain _ < "$PROOF/plain.out"
[[ $turbo == @salesforce/cli/* && $turbo == "$plain" ]]

for file in sf-turbo.sh resolve.mjs doctor.mjs; do
  cmp "$REPO/$file" "$HOME/.sf-turbo/$file"
done
test -s "$HOME/.cache/sf-turbo/resolved.sh"
run doctor sf-turbo doctor
grep -qF "@salesforce/cli ${turbo##*/} " "$PROOF/doctor.out"
echo READY
. "$PROOF/steps"
echo PASS
SESSION

{
  echo "$shell in $work/home"
  echo "$ bash $repo/install.sh"
  "${clean[@]}" bash "$repo/install.sh"
  if [[ $OSTYPE == darwin* ]]; then
    "${clean[@]}" script -q /dev/null "$shell" -ic '. ./session' </dev/null
  else
    "${clean[@]}" script -qec "exec $1 -ic '. ./session'" /dev/null </dev/null
  fi
} 2>&1 | tee "$proof/terminal.log"
