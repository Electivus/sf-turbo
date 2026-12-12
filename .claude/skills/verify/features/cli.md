# Run Salesforce commands

Use the accelerated `sf` command without changing CLI results, failure codes, or the ability to debug.

## Sub-features

- `cli-output` preserves the CLI version and JSON results.
- `cli-error` returns the same nonzero status as plain `sf`.
- `cli-cache` writes bytecode to the advertised cache.
- `cli-debug` restores debug output unless the user explicitly disables logging.

## How to get to it (user POV)

- Type `sf --version` or `sf config list --json`. Prefix with `command` to bypass the function.
- Run an invalid command to check failure handling.
- Append `--dev-debug` to `sf config list` or set `DEBUG` and `SF_LOG_LEVEL`. Set `SF_DISABLE_LOG_FILE=true` to override logging.

## Driving it with drive.sh

Preconditions: The selected Node supports the compile cache. The home contains no org or project config.

```bash
.claude/skills/verify/drive.sh bash <<'SH'
run config sf config list --json
run direct command sf config list --json
cmp "$PROOF/config.out" "$PROOF/direct.out"
node -e '
  const r = JSON.parse(require("fs").readFileSync(0))
  if (r.status !== 0 || !Array.isArray(r.result)) process.exit(1)
' < "$PROOF/config.out"
run bad sf this-command-does-not-exist </dev/null || :
run direct_bad command sf this-command-does-not-exist </dev/null || :
test "$(cat "$PROOF/bad.exit")" -ne 0
cmp "$PROOF/bad.exit" "$PROOF/direct_bad.exit"
find "$HOME/.cache/sf-turbo/node-compile-cache" -type f | wc -l > "$PROOF/cache.count"
test "$(cat "$PROOF/cache.count")" -gt 100
run debug sf config list --dev-debug
DEBUG='sf:*' SF_LOG_LEVEL=trace run env_debug sf config list
grep -q TRACE "$PROOF/env_debug.out" "$PROOF/env_debug.err"
SF_DISABLE_LOG_FILE=true run quiet sf config list --dev-debug
test "$(cat "$PROOF/debug.out" "$PROOF/debug.err" | wc -l)" -gt 20
test "$(cat "$PROOF/quiet.out" "$PROOF/quiet.err" | wc -l)" -le 20
SH
```

- **Compare results.** Check the startup version pair and both successful JSON documents.
- **Reject the invalid command.** Inspect both error streams for the unknown command and compare the exit files.
- **Check disk and logs.** Require more than 100 cache files, traces with both debug entry points, and no traces with the explicit override.

## Gotchas

- Use the selected Node version in `status.out`. An installer can bundle a different Node. Below 22.1, report the cache journey as failed.
- `DEBUG` selects the log destination, not the verbosity. Set `SF_LOG_LEVEL=trace` for visible traces. All debug commands must succeed. The line threshold follows `test/integration.sh`.
