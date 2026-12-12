# sf-turbo verification map

Start each recipe from the repository root with the [driver](../SKILL.md). Each block installs this checkout, opens a clean terminal, and runs the health check before the first action. The initial labels are `status`, `turbo`, `plain`, and `doctor`.

## Features

- [Install and reload](install.md) covers Bash and zsh startup, reinstalling, and manual sourcing.
- [Inspect and refresh](status.md) covers `sf-turbo`, `status`, `refresh`, and `doctor`.
- [Run Salesforce commands](cli.md) covers JSON, error codes, debug logging, and the compile cache.
- [Switch acceleration](session.md) covers `off`, `on`, and session scope.
- [Compare startup times](bench.md) covers default and explicit benchmarks.

## Proof rules

- Run every listed entry point for the feature. Preserve the action, output, and independent state check. A `PASS` for one block does not cover another.
- Report any missing prerequisite as a failed journey with the attempted command and reason. Do not substitute a different shell, CLI, or command.
- The CLI and benchmark recipes use the same real commands as [the integration test](../../../../test/integration.sh). That test sources the wrapper directly. It does not prove interactive rc loading.
- For Windows, use the repository's Git Bash integration job. A Unix PTY run does not verify Windows shims. `npm test` checks resolver layouts with fixtures, not real CLI startup.
