# Contribuindo

Obrigado por ajudar. Algumas regras para manter o sf-turbo pequeno e seguro:

- **Nada de alterar o Salesforce CLI.** O projeto só usa o que o sf já suporta: variáveis de ambiente, `sf config`, e chamar `node` + `bin/run.js`. Patches em `node_modules` estão fora do escopo.
- **Toda mudança de desempenho vem com número.** No PR, informe o comando, o sistema operacional e a mediana antes e depois. `sf-turbo bench` já gera isso.
- **O caminho rápido não pode abrir processos.** A função `sf` só usa builtins do shell, além do próprio `node`. Nos testes, `strace -f -e trace=execve` deve mostrar só o node.
- **Precisa funcionar em bash 3.2 (macOS), bash 5 (Git Bash) e zsh.**

## Rodando localmente

```bash
npm test                                   # testes do detector de instalação
shellcheck -s bash sf-turbo.sh install.sh test/integration.sh
zsh -n sf-turbo.sh
bash test/integration.sh                   # exige sf e node no PATH; usa um HOME temporário
```

## Fluxo

1. Crie um branch a partir de `main` e abra um PR. O `main` é protegido e aceita só merges via PR com o CI verde.
2. Use mensagens no formato [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`…).
3. O merge é sempre squash.
