# Install and reload

Install sf-turbo once, use it from a new terminal, and reinstall without duplicating the startup hook.

## Sub-features

- `install-rc` loads the wrapper in new interactive Bash and zsh terminals.
- `install-repeat` keeps a single hook on reinstall.
- `install-source` enables the wrapper in an existing shell without changing ordinary scripts.

## How to get to it (user POV)

- Run `bash install.sh`. Open a new Bash or zsh terminal.
- To use the current shell instead, run `. "$HOME/.sf-turbo/sf-turbo.sh"`.

## Driving it with drive.sh

Preconditions: Both Bash and zsh must be on `PATH`.

```bash
for shell in bash zsh; do
  .claude/skills/verify/drive.sh "$shell" <<'SH' || exit 1
rc="$HOME/.${SHELL##*/}rc"
run hook grep -F '.sf-turbo/sf-turbo.sh' "$rc"
test "$(wc -l < "$PROOF/hook.out")" -eq 1
cp "$rc" "$PROOF/rc.before"
run reinstall bash "$REPO/install.sh"
grep -qF 'já configurado' "$PROOF/reinstall.out"
run unchanged cmp "$PROOF/rc.before" "$rc"
run script "$SHELL" -c 'command -v sf'
grep -q '^/' "$PROOF/script.out"
run manual "$SHELL" -c '. "$HOME/.sf-turbo/sf-turbo.sh" && sf-turbo status'
cmp "$PROOF/status.out" "$PROOF/manual.out"
SH
done
```

- **Open each shell.** Require `READY` and one hook in the matching `.bashrc` or `.zshrc`.
- **Reinstall.** Look for `já configurado`. Require an unchanged rc file.
- **Source manually.** The plain script resolves an external `sf` path. After sourcing, the status matches the new terminal.

## Gotchas

- The installer creates `.zshrc` only if it exists already or `SHELL` ends in `/zsh`. A Bash launch alone does not test zsh.
- Reinstalling clears the resolver cache. Compare the startup files, not cache timestamps.
