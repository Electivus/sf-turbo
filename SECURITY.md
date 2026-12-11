# Segurança

O sf-turbo roda no shell de quem o instala e chama o Salesforce CLI, que guarda credenciais de orgs. Por isso, trate como vulnerabilidade qualquer coisa que faça o sf-turbo executar código ou um node diferente do esperado, vazar tokens ou alterar arquivos fora de `~/.sf-turbo` e `~/.cache/sf-turbo`.

**Não abra issue pública para vulnerabilidades.** Use o reporte privado do GitHub: aba **Security** → **Report a vulnerability**. A resposta inicial sai em até 7 dias.

Só a versão mais recente do branch `main` recebe correções.
