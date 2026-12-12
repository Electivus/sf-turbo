---
name: verify
description: Verify sf-turbo in an isolated interactive Bash or zsh terminal with the real Salesforce CLI. Use after changes to installation, sf dispatch, caching, session controls, diagnostics, or benchmarks.
---

# Verify sf-turbo

Read the [feature map](features/README.md) first. Run commands from the checkout root. Never run `install.sh` against your own home.

## Launch

Use macOS or Linux with Bash, `script` (BSD or util-linux), Node 22.1+ and a real `sf` on `PATH`. Use Node 22 or 24 to match CI. The wrapper has no build step, server, login, or seed data.

```bash
.claude/skills/verify/drive.sh bash </dev/null
```

The driver runs `bash install.sh` under a fresh home, then opens an interactive shell in a private PTY. It loads the installed rc hook, runs `sf-turbo status` and compares `sf --version` with `command sf --version`. Require `READY` before any feature steps. The shell exits and cleanup runs even with no steps.

## Doctor

When a run looks wrong, start with the launch command above. Inside the warmed shell, the read-only check is `sf-turbo doctor`. The driver compares all three installed files with this checkout and checks that the reported CLI version matches both command paths. Inspect `doctor.out` for the installation kind, entry, and cache under the temporary home.

Do not use a cold `status` or `doctor` as a read-only probe. Either can create `resolved.sh`. A fallback message with exit code 0 is not an accelerated installation.

## Drive

Run the whole recipe for each affected [feature](features/README.md). For example, compare both status entry points in one terminal:

```bash
.claude/skills/verify/drive.sh bash <<'SH'
run shorthand sf-turbo
cmp "$PROOF/status.out" "$PROOF/shorthand.out"
SH
```

Use the real shell functions and public CLI commands. Never set resolver internals, fake an installation, or replace `sf`. Mock only an external service at an existing production boundary. These recipes need no mocks.

## Evidence

Keep the directory printed after `Evidence:` under `/tmp/sf-turbo-verify.*`. Report the feature, shell, entry points, exit code, and path. Read `steps`, `terminal.log`, and each action's `.out`, `.err`, and `.exit` files. Require `driver.exit` to contain 0, `PASS` in the transcript, and the mapped results. Check actual rc files, cache entries, or log output where the feature changes them.

A dry run is not proof that nothing happened. Verify any claimed omission against files, network activity, or refs. The driver disables telemetry and update checks for both CLI paths. It does not prove the wrapper's telemetry default or block network access. Never use an org, deploy, or login as a probe. Review paths and debug logs before sharing.

## Cleanup

The driver waits for its PTY and removes only its own `work/` on exit, including failures. Check that `work/` is gone and `terminal.log` still exists. After a forced stop, confirm the run has ended before removing its leftover `work/`. Never kill by name or delete the proof directory.

## Helpers

[drive.sh](drive.sh) takes `bash` or `zsh` and reads trusted shell steps from stdin. It resets the environment except for `PATH` and sets a private home, working directory, and temp directory. Concurrent drives do not share state. Keep session changes in one quoted heredoc.

`run label command args...` records both streams and the exit code, then returns that code. Use a new label per action. `$PROOF` holds the evidence and `$REPO` points to the checkout. Redirect stdin from `/dev/null` for a health check alone.
