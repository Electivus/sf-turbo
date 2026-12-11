# sf-turbo

[![ci](https://github.com/Electivus/sf-turbo/actions/workflows/ci.yml/badge.svg)](https://github.com/Electivus/sf-turbo/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> **English:** a shell function that makes the Salesforce CLI (`sf`) start 20–35% faster without touching any of its files. It calls `node` + `bin/run.js` directly (skipping the npm/installer shims), turns on Node's compile cache and skips the per-command log worker thread and telemetry upload. Works in Git Bash on Windows, zsh/bash on macOS and Linux. Run `bash install.sh`, then `sf-turbo bench`.

Deixa o Salesforce CLI (`sf`) mais rápido no terminal **sem alterar nenhum arquivo do @salesforce/cli**. É uma função de shell, junto com variáveis de ambiente e configurações que o próprio sf já suporta. Funciona no Git Bash do Windows, no zsh/bash do macOS e no Linux.

## O que muda

| Mudança | Por quê (no código do sf) | Ganho medido |
|---|---|---|
| Chama `node … @salesforce/cli/bin/run.js` direto | O shim do npm (`sf`) e o script do instalador abrem de 4 a 8 processos (`dirname`, `sed`, `uname`, `cygpath`, `readlink`…) antes do node. No Git Bash cada processo custa caro. | ~0 no Linux; no Git Bash, a economia são esses processos a cada comando |
| `NODE_COMPILE_CACHE` | Um comando como `org list` carrega cerca de 1.000 arquivos JS só do `@salesforce/core` (zod, undici, jsforce, ajv…). O cache de bytecode do V8 (Node ≥ 22.1) poupa a recompilação deles a cada execução. | −15 a −25% na carga dos módulos |
| `SF_DISABLE_LOG_FILE=true` | Por padrão, o logger (pino) sobe uma *worker thread* para gravar `~/.sf/sf-AAAA-MM-DD.log`, e na saída fica esperando o flush dela. | −100 a −250 ms |
| `SF_DISABLE_TELEMETRY=true` | Depois de **cada** comando o sf abre outro processo node para enviar telemetria (~1,6 s de CPU aqui). Isso compete com o próximo comando. | Tira esse processo extra |

Medição com sf 2.163.1 e Node 22.23.5, num Linux de 2 vCPUs, pegando a mediana de 10 execuções intercaladas:

| Comando | Padrão | sf-turbo | |
|---|---|---|---|
| `sf --version` | 529 ms | 397 ms | −25% |
| `sf config list` | 1419 ms | 1106 ms | −22% |
| `sf org list` | 1449 ms | 934 ms | −36% |

O CI roda o `sf-turbo bench` de verdade em cada sistema (sf 2.161, `sf --version`, mediana de 3 execuções):

| Runner do GitHub Actions | Padrão | sf-turbo | |
|---|---|---|---|
| Windows + Git Bash, Node 24 | 1705 ms | 1188 ms | −30% |
| Windows + Git Bash, Node 22 | 1982 ms | 1495 ms | −25% |
| Ubuntu, Node 24 | 459 ms | 313 ms | −32% |
| macOS, Node 24 | 274 ms | 203 ms | −26% |

Para ver o ganho na sua máquina, rode `sf-turbo bench`.

## Instalar

```bash
git clone https://github.com/Electivus/sf-turbo.git && cd sf-turbo
bash install.sh          # copia para ~/.sf-turbo e adiciona uma linha no ~/.bashrc (e no ~/.zshrc, se existir)
# abra um terminal novo
sf-turbo status          # mostra qual instalação do sf foi detectada (npm / instalador / instalador autoatualizado)
sf-turbo bench           # compara sf padrão x sf-turbo (padrão: "sf org list", 5x)
sf-turbo bench 5 project deploy preview -o minha-org
sf-turbo doctor          # plugins com hooks, telemetria, Node, Defender…
```

Outros comandos:

- `sf-turbo off` / `sf-turbo on`: desliga ou religa o sf-turbo só no terminal atual.
- `sf-turbo refresh`: detecta a instalação de novo. Normalmente não é preciso, porque após `npm update`, `sf update` ou a autoatualização ele percebe sozinho.

Comportamento:

- Vale só para o `sf` que você digita num shell interativo. Scripts, CI e as extensões do VS Code continuam usando o sf normal.
- Se você já definiu uma das variáveis acima, o seu valor é o que vale.
- `--dev-debug` (ou `DEBUG=…`) religa o log automaticamente para aquele comando. Sem isso, a saída de debug sumiria.
- Se a instalação não for reconhecida (Volta, pnpm…), o sf-turbo usa o `sf` normal.

## Ajustes persistentes (valem também para VS Code e scripts)

```bash
sf config set disable-telemetry true --global
```

No Windows, para valer também fora do Git Bash, sem admin e sem PowerShell (abrir um terminal novo depois):

```bash
setx SF_DISABLE_TELEMETRY true
setx SF_DISABLE_LOG_FILE true      # opcional: só para quem não precisa dos logs em ~/.sf
```

## Deploy/retrieve lentos (sandbox)

- **Sandbox em que você não usa source tracking.** Rode `sf org disable tracking -o <alias>`. Com isso o sf deixa de consultar `SourceMember` depois de cada deploy e de comparar o projeto local inteiro antes de cada deploy ou retrieve. Com o tracking desligado, o deploy precisa de `--source-dir`, `--manifest` ou `--metadata`. Para voltar: `sf org enable tracking -o <alias>`.
- **Quando você usa o tracking**, mas o polling de `SourceMember` pós-deploy está demorando:
  - `SF_DISABLE_SOURCE_MEMBER_POLLING=true` pula essa espera. O tracking pode ficar defasado até o próximo retrieve.
  - `SF_SOURCE_MEMBER_POLLING_TIMEOUT=<segundos>` limita o tempo de espera.

## O que não recomendo

- `SF_SOURCE_TRACKING_ASSUME_SYNCED=true`: faz o sf assumir que nada mudou localmente, e alterações podem ficar de fora do deploy sem aviso.
- `SF_USE_GENERIC_UNIX_KEYCHAIN=true` no macOS: evita uma chamada ao `security` por comando, mas troca a chave de criptografia e obriga a logar de novo em todas as orgs. O ganho é pequeno.
- Pular o aviso de nova versão (`SF_SKIP_NEW_VERSION_CHECK`): medi e não muda nada no tempo.

## Achados no código do sf (para referência, sem mexer nele)

- **Bug em instalações via npm:** definir só `SF_AUTOUPDATE_DISABLE=true`, como diz a documentação, faz o hook do `@oclif/plugin-update` disparar `sf update --autoupdate` em background. Esse processo fica parado no debounce enquanto você usa o CLI. A causa é que o `cli/src/cli.ts` só normaliza para `SF_DISABLE_AUTOUPDATE` no caminho do instalador. Se você usa a primeira variável, defina as duas.
- `EnvVars.get` do `@salesforce/core` recria um `Map` com todo o ambiente para cada propriedade de config consultada, várias vezes por comando. Com cerca de 250 variáveis de ambiente isso dá dezenas de ms.
- Plugins de usuário com hooks em `init`/`prerun`/`postrun`/`finally` rodam em todo comando. O `sfdx-hardis`, por exemplo, registra 7 hooks. O `sf-turbo doctor` lista esses plugins.
- O `cli/src/cli.ts` já lista `SF_COMPILE_CACHE` entre as variáveis de debug, mas nada no código usa essa variável. O compile cache só funciona por fora, via `NODE_COMPILE_CACHE`, que é o que o sf-turbo faz.

## Arquivos

- `sf-turbo.sh`: funções `sf` e `sf-turbo`. No caminho rápido usa só builtins do shell, sem processos extras.
- `resolve.mjs`: detecta a instalação (npm, instalador ou instalador autoatualizado em `%LOCALAPPDATA%\sf\client` ou `~/.local/share/sf/client`) e escolhe o node certo.
- `doctor.mjs`: diagnóstico.
- `install.sh`: instalação idempotente.
- `test/`: testes do detector de instalação (`npm test`) e teste de ponta a ponta com o sf real (`test/integration.sh`), que o CI roda em Linux, macOS e Windows (Git Bash) com Node 22 e 24.

## Contribuir e segurança

Veja [CONTRIBUTING.md](CONTRIBUTING.md). Vulnerabilidades: [SECURITY.md](SECURITY.md).

## Aviso

Projeto independente, sem vínculo com a Salesforce. "Salesforce" e "Salesforce CLI" são marcas da Salesforce, Inc. Licença [MIT](LICENSE).
