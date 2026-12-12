# Inspect and refresh the installation

Check which Salesforce CLI sf-turbo runs, rebuild its cached selection, and inspect diagnostics.

## Sub-features

- `status-default` reports the same installation with or without the `status` argument.
- `status-refresh` restores a missing resolution file.
- `status-doctor` reports the selected CLI, Node, cache, telemetry, and user plugins.

## How to get to it (user POV)

- Run `sf-turbo` or `sf-turbo status`.
- Run `sf-turbo refresh` to detect the installation again.
- Run `sf-turbo doctor` to see diagnostics and recommendations.

## Driving it with drive.sh

Preconditions: The driver recognized the real CLI. The disposable home has no user plugins.

```bash
.claude/skills/verify/drive.sh bash <<'SH'
run shorthand sf-turbo
cmp "$PROOF/status.out" "$PROOF/shorthand.out"
state="$HOME/.cache/sf-turbo/resolved.sh"
mv "$state" "$PROOF/resolved.before"
run refresh sf-turbo refresh
test -s "$state"
cmp "$PROOF/status.out" "$PROOF/refresh.out"
cp "$state" "$PROOF/resolved.after"
run diagnostics sf-turbo doctor
cmp "$PROOF/resolved.after" "$state"
grep -F 'telemetria desligada globalmente' "$PROOF/diagnostics.out"
grep -F 'nenhum plugin de usuário/JIT instalado' "$PROOF/diagnostics.out"
SH
```

- **Compare status.** Both forms show `sf-turbo: ON` with the same installation kind, version, entry, Node, and cache.
- **Refresh.** Confirm a new nonempty `resolved.sh` and the same CLI selection.
- **Diagnose.** Match the CLI and entry against `status.out`. Confirm the empty plugin list and unchanged resolver contents.

## Gotchas

- Unknown installations fall back to ordinary `sf`. Report this as a failed prerequisite for the accelerated journey.
- These diagnostics describe the temporary home. Do not apply recommendations or change global config.
