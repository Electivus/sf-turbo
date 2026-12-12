# Compare startup times

Compare ordinary and accelerated startup for the default org listing or an explicit command.

## Sub-features

- `bench-default` selects `sf org list` and five samples per path.
- `bench-explicit` accepts a run count and Salesforce CLI arguments.

## How to get to it (user POV)

- Run `sf-turbo bench` with no arguments.
- Run `sf-turbo bench 3 --version` for the short comparison used by CI.

## Driving it with drive.sh

Preconditions: Use the empty verification home. Bash before version 5 needs Perl with `Time::HiRes`. Allow time for the pauses between samples.

```bash
.claude/skills/verify/drive.sh bash <<'SH'
run orgs sf org list
run plain_orgs command sf org list
cmp "$PROOF/orgs.out" "$PROOF/plain_orgs.out"
run default sf-turbo bench
run version sf-turbo bench 3 --version
grep -F "'sf org list'  (5x cada" "$PROOF/default.out"
grep -F "'sf --version'  (3x cada" "$PROOF/version.out"
for report in "$PROOF/default.out" "$PROOF/version.out"; do
  grep -E 'sf padrão +: +[0-9]+ ms \(mediana\)' "$report"
  grep -E 'sf-turbo +: +[0-9]+ ms \(mediana\).*%' "$report"
done
SH
```

- **Check inputs.** Both org listings must succeed without any signed-in orgs. Launch already checked both version commands.
- **Compare reports.** Match the command and count in each heading. Require two medians in milliseconds and a percentage, even if negative.

## Gotchas

- The benchmark repeats real actions, including warmup. Never pass a state-changing command. It suppresses command output and can print timings for failures.
- This verifies the report, not a speedup. The driver disables telemetry for both paths. Do not cite the difference as a performance result.
