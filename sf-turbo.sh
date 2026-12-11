# sf-turbo — faster Salesforce CLI (sf) startup for interactive shells.
# Source it from ~/.bashrc (Git Bash on Windows, Linux) or ~/.zshrc (macOS):
#   [ -f "$HOME/.sf-turbo/sf-turbo.sh" ] && . "$HOME/.sf-turbo/sf-turbo.sh"
#
# What it does (only for the `sf` you type in this shell; scripts and VS Code are untouched):
#   * calls node + @salesforce/cli/bin/run.js directly, skipping the npm/oclif shell shims
#     (on Git Bash each shim spawns 4-8 MSYS processes before node even starts)
#   * NODE_COMPILE_CACHE: V8 bytecode cache for the ~1-3k JS files sf loads per command (Node >= 22.1)
#   * SF_DISABLE_LOG_FILE=true: skips the pino worker thread that writes ~/.sf/sf-YYYY-MM-DD.log
#     (automatically turned back on when you pass --dev-debug or set DEBUG)
#   * SF_DISABLE_TELEMETRY=true: no extra node process uploading telemetry after every command
# Any of these env vars you already set yourself wins over the defaults above.
#
# Commands: sf-turbo status | doctor | bench [runs] [sf args...] | refresh | off | on

SF_TURBO_HOME="${SF_TURBO_HOME:-$HOME/.sf-turbo}"
SF_TURBO_CACHE_DIR="${SF_TURBO_CACHE_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/sf-turbo}"
SF_TURBO_STATE="$SF_TURBO_CACHE_DIR/resolved.sh"
[ -n "${ZSH_VERSION:-}" ] && zmodload zsh/datetime 2>/dev/null # EPOCHREALTIME for `sf-turbo bench`

# path of the real `sf` on PATH, bypassing this function and aliases
_sf_turbo_which() {
  if [ -n "${ZSH_VERSION:-}" ]; then whence -p sf; else type -P sf; fi
}

_sf_turbo_resolve() {
  local real
  real="$(_sf_turbo_which)"
  [ -n "$real" ] || return 1
  mkdir -p "$SF_TURBO_CACHE_DIR" || return 1
  command node "$SF_TURBO_HOME/resolve.mjs" "$real" "$SF_TURBO_CACHE_DIR" >"$SF_TURBO_STATE.tmp" 2>/dev/null &&
    mv -f "$SF_TURBO_STATE.tmp" "$SF_TURBO_STATE" || return 1
  # shellcheck source=/dev/null
  . "$SF_TURBO_STATE"
}

# fast path uses only shell builtins (no forks); re-resolves when the CLI was updated
_sf_turbo_ready() {
  # shellcheck source=/dev/null
  if [ -z "${SF_TURBO_KIND:-}" ] && [ -f "$SF_TURBO_STATE" ]; then . "$SF_TURBO_STATE"; fi
  if [ -n "${SF_TURBO_KIND:-}" ] && [ -f "$SF_TURBO_STATE" ] && ! [ "${SF_TURBO_WATCH:-}" -nt "$SF_TURBO_STATE" ]; then
    [ "$SF_TURBO_KIND" = unknown ] && return 1
    [ -f "$SF_TURBO_ENTRY" ] && return 0
  fi
  _sf_turbo_resolve && [ "$SF_TURBO_KIND" != unknown ]
}

# SF_TURBO_NODE / SF_TURBO_ENTRY / ... come from the sourced state file
# shellcheck disable=SC2153
sf() {
  if [ "${SF_TURBO_DISABLE:-}" = 1 ] || ! _sf_turbo_ready; then
    command sf "$@"
    return
  fi
  local _dbg="${DEBUG:-}" _a _log
  for _a in "$@"; do [ "$_a" = --dev-debug ] && _dbg=1; done
  if [ -n "$_dbg" ]; then _log="${SF_DISABLE_LOG_FILE:-false}"; else _log="${SF_DISABLE_LOG_FILE:-true}"; fi
  if [ -n "${NODE_COMPILE_CACHE:-$SF_TURBO_COMPILE_CACHE}" ]; then
    NODE_COMPILE_CACHE="${NODE_COMPILE_CACHE:-$SF_TURBO_COMPILE_CACHE}" \
      SF_BINPATH="${SF_BINPATH:-$SF_TURBO_BINPATH}" \
      SF_DISABLE_TELEMETRY="${SF_DISABLE_TELEMETRY:-true}" \
      SF_DISABLE_LOG_FILE="$_log" \
      "$SF_TURBO_NODE" --no-deprecation "$SF_TURBO_ENTRY" "$@"
  else
    SF_BINPATH="${SF_BINPATH:-$SF_TURBO_BINPATH}" \
      SF_DISABLE_TELEMETRY="${SF_DISABLE_TELEMETRY:-true}" \
      SF_DISABLE_LOG_FILE="$_log" \
      "$SF_TURBO_NODE" --no-deprecation "$SF_TURBO_ENTRY" "$@"
  fi
}

_sf_turbo_now() { # epoch seconds with decimals; EPOCHREALTIME uses the locale radix (pt_BR -> comma)
  local t="${EPOCHREALTIME:-}"
  if [ -z "$t" ]; then t="$(perl -MTime::HiRes=time -e 'printf "%.6f", time')"; fi
  printf '%s' "${t//,/.}"
}

_sf_turbo_bench() {
  local runs="${1:-5}" i t0 t1 plain="" turbo=""
  [ $# -gt 0 ] && shift
  [ $# -eq 0 ] && set -- org list
  echo "sf-turbo bench: 'sf $*'  (${runs}x cada, intercalado, após 1 aquecimento)"
  command sf "$@" >/dev/null 2>&1
  sf "$@" >/dev/null 2>&1
  for ((i = 1; i <= runs; i++)); do
    t0="$(_sf_turbo_now)"; command sf "$@" >/dev/null 2>&1; t1="$(_sf_turbo_now)"
    plain="$plain $t0:$t1"
    sleep 2 # let the default sf's detached telemetry upload finish so it doesn't steal CPU from the next sample
    t0="$(_sf_turbo_now)"; sf "$@" >/dev/null 2>&1; t1="$(_sf_turbo_now)"
    turbo="$turbo $t0:$t1"
  done
  printf '%s\n%s\n' "$plain" "$turbo" | awk '
    function med(line,   n, i, j, a, p, tmp) {
      n = split(line, p, " ")
      for (i = 1; i <= n; i++) { split(p[i], tmp, ":"); a[i] = (tmp[2] - tmp[1]) * 1000 }
      for (i = 1; i <= n; i++) for (j = i + 1; j <= n; j++) if (a[j] < a[i]) { t = a[i]; a[i] = a[j]; a[j] = t }
      return a[int((n + 1) / 2)]
    }
    NR == 1 { p = med($0) } NR == 2 { q = med($0) }
    END { printf "  sf padrão : %6.0f ms (mediana)\n  sf-turbo  : %6.0f ms (mediana)  -> %.0f%% mais rápido\n", p, q, (p - q) / p * 100 }'
}

sf-turbo() {
  case "${1:-status}" in
  status)
    if _sf_turbo_ready; then
      echo "sf-turbo: ON  (${SF_TURBO_KIND}, @salesforce/cli ${SF_TURBO_VERSION}, node ${SF_TURBO_NODE_VERSION})"
      echo "  entry : $SF_TURBO_ENTRY"
      echo "  node  : $SF_TURBO_NODE"
      echo "  cache : ${SF_TURBO_COMPILE_CACHE:-(desligado: precisa de Node >= 22.1)}"
    else
      echo "sf-turbo: instalação do sf não reconhecida; usando o sf normal. Rode: sf-turbo doctor"
    fi
    [ "${SF_TURBO_DISABLE:-}" = 1 ] && echo "  (desligado nesta sessão: sf-turbo on para religar)"
    return 0
    ;;
  doctor)
    _sf_turbo_ready
    SF_TURBO_STATE="$SF_TURBO_STATE" command node "$SF_TURBO_HOME/doctor.mjs" "$(_sf_turbo_which)"
    ;;
  bench) shift; _sf_turbo_bench "$@" ;;
  refresh) rm -f "$SF_TURBO_STATE"; unset SF_TURBO_KIND SF_TURBO_ENTRY; _sf_turbo_resolve; sf-turbo status ;;
  off) SF_TURBO_DISABLE=1; echo "sf-turbo desligado nesta sessão" ;;
  on) unset SF_TURBO_DISABLE; sf-turbo status ;;
  *) echo "uso: sf-turbo [status|doctor|bench [runs] [args do sf]|refresh|off|on]"; return 2 ;;
  esac
}
