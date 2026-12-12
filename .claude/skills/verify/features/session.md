# Switch acceleration in one terminal

Turn acceleration off for the current shell, then restore it without reinstalling.

## Sub-features

- `session-off` runs the ordinary CLI while the wrapper is disabled.
- `session-scope` leaves a new shell enabled.
- `session-on` resumes cache writes in the original shell.

## How to get to it (user POV)

- Run `sf-turbo off` and check `sf-turbo status`.
- Open a second terminal to compare. Return to the first and run `sf-turbo on`.

## Driving it with drive.sh

Preconditions: Node 22.1+ populated the temporary compile cache during launch.

```bash
.claude/skills/verify/drive.sh bash <<'SH'
cache="$HOME/.cache/sf-turbo/node-compile-cache"
mv "$cache" "$HOME/first-cache"
run off sf-turbo off
run disabled sf-turbo status
grep -F 'desligado nesta sessão' "$PROOF/disabled.out"
run bypass sf --version
cmp "$PROOF/plain.out" "$PROOF/bypass.out"
run no_cache test ! -e "$cache"
"$SHELL" -ic 'sf-turbo status' > "$PROOF/second.out"
run independent cmp "$PROOF/status.out" "$PROOF/second.out"
run on sf-turbo on
cmp "$PROOF/status.out" "$PROOF/on.out"
run enabled sf --version
cmp "$PROOF/turbo.out" "$PROOF/enabled.out"
run cached find "$cache" -type f -print -quit
test -s "$PROOF/cached.out"
SH
```

- **Disable.** Expect `desligado nesta sessão`, the plain version, and no new compile cache.
- **Open another shell.** Its status matches the original enabled status.
- **Re-enable.** The disabled note disappears. A new `sf --version` writes cache files again.

## Gotchas

- The status heading can still say `ON` while disabled. Check the session note and actual cache writes.
- Keep `off` and `on` in the same drive. Independent drives cannot prove a session transition.
