# Gates de CI

A validação usa Node.js 24.18.1 da `.nvmrc` e npm 11.16.0 antes de `npm ci`.
Os gates exigem lint, tipos, cobertura unitária, build, árvore completa de peers
e `npm audit` completo/produção.

## Escopo da cobertura

Os thresholds continuam em 90% de statements, branches, functions e lines
do conjunto incluído pelo Vitest. Não representam 90% de todo o aplicativo.
As exclusões vigentes em `vitest.config.mts` foram preservadas:

| Exclusão | Validação complementar necessária |
| --- | --- |
| Convenções page/layout/loading/error/not-found | Guards HTTP e redirects nos testes unitários; jornadas autenticadas conferidas manualmente |
| Componentes landing/brand e constants/brand | Inspeção manual em desktop/mobile, navegação por âncoras e reduced motion |
| Componentes layout/providers | Inspeção manual de cabeçalho, perfil e navegação autenticada |
| Componentes ui | Testes unitários de formulários e acessibilidade; interação conferida manualmente |
| Componentes ai-elements | Inspeção manual de conversa persistida, streaming, retry e reload |
| Declarações e arquivos gerados | Tipos/build; sem exclusão adicional de lógica para compensar cobertura |

A validação local não comprova que secrets, proteção de branches ou o ambiente
GitHub já foram configurados. Essas configurações e o resultado da execução
remota devem ser conferidos separadamente.
