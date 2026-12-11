#!/usr/bin/env bash
# Installs sf-turbo into ~/.sf-turbo and hooks it into ~/.bashrc and/or ~/.zshrc (idempotent).
# Works in Git Bash (Windows), macOS (zsh/bash) and Linux. No admin rights needed.
set -euo pipefail

src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
dest="${SF_TURBO_HOME:-$HOME/.sf-turbo}"
# shellcheck disable=SC2016 # expanded later, when the rc file runs
line='[ -f "$HOME/.sf-turbo/sf-turbo.sh" ] && . "$HOME/.sf-turbo/sf-turbo.sh"'

command -v node >/dev/null || { echo "node não encontrado no PATH" >&2; exit 1; }
mkdir -p "$dest"
cp "$src/sf-turbo.sh" "$src/resolve.mjs" "$src/doctor.mjs" "$dest/"
rm -f "${XDG_CACHE_HOME:-$HOME/.cache}/sf-turbo/resolved.sh" # force re-resolution

rcs=("$HOME/.bashrc")
if [ -f "$HOME/.zshrc" ] || [[ "${SHELL:-}" == */zsh ]]; then rcs+=("$HOME/.zshrc"); fi
for rc in "${rcs[@]}"; do
  touch "$rc"
  if grep -qF '.sf-turbo/sf-turbo.sh' "$rc"; then
    echo "já configurado em $rc"
  else
    printf '\n# sf-turbo: Salesforce CLI mais rápido (github.com/Electivus/sf-turbo)\n%s\n' "$line" >>"$rc"
    echo "adicionado em $rc"
  fi
done

echo
echo "Pronto. Abra um novo terminal (ou rode: . ~/.sf-turbo/sf-turbo.sh) e depois:"
echo "  sf-turbo status    # confirma a instalação detectada"
echo "  sf-turbo bench     # mede sf padrão x sf-turbo no seu PC"
echo "  sf-turbo doctor    # plugins com hooks, telemetria, Defender, etc."
