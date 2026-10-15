# Gates de CI

A CI usa Node.js 24.18.1 da `.nvmrc` e verifica npm 11.16.0 antes de `npm ci`.
A matriz pública exige lint, tipos, cobertura, build, árvore completa de peers,
`npm audit` completo/produção e 6 cenários Chromium desktop/mobile.
`test:e2e` coleta somente a landing pública; os testes autenticados têm
configuração e comandos separados.

## Execução autenticada

Push em main/develop e execução manual usam o ambiente GitHub `e2e`.
Configure nele as variáveis `E2E_SUPABASE_PROJECT_REF` e
`E2E_SUPABASE_URL`, além dos secrets `E2E_SUPABASE_PUBLISHABLE_KEY` e
`E2E_SUPABASE_SERVICE_ROLE_KEY`, correspondentes ao projeto atual autorizado.
Restrinja o ambiente às branches confiáveis. Não é necessário outro projeto
Supabase. O código valida URL/ref/credenciais antes de qualquer fixture e falha
se o target explícito estiver ausente; não usa credenciais de administrador
local como alternativa.

PRs, inclusive internos, não recebem esses secrets. O job de escopo registra
explicitamente que auth/banco não foram executados. Um resultado verde só dos
jobs públicos não comprova validação integral: é obrigatório concluir
`test:authenticated` e `test:database` num contexto confiável antes de publicar.
O workflow não publica o app nem executa `pull_request_target`.

O smoke autenticado cobre login, navegação e logout com tenants/usuários
exclusivos registrados em manifests locais e
limpam apenas seus UUIDs. Execuções sensíveis são serializadas e um novo push
não cancela automaticamente a limpeza da execução anterior.
`RUN_LEVEL_ZERO_LIVE`, `RUN_CONFIG_CHAT_LIVE` e
`RUN_CONFIG_PERSISTENCE` ficam falsos. O smoke de autenticação mantém a IA desligada. O provider sintético em
loopback é exercitado pelos testes unitários de transporte, sem chamadas a
providers reais. As suítes de jornada completa referenciadas pela branch
recebida não estavam versionadas; este merge não atribui cobertura a elas.

Não são enviados artefatos brutos de Playwright, screenshots autenticados,
traces, cookies, downloads ou manifests ao GitHub. Traces autenticados ficam
desativados. O resumo do job contém apenas o estado dos comandos.

## Escopo da cobertura

Os thresholds continuam em 90% de statements, branches, functions e lines
do conjunto incluído pelo Vitest. Não representam 90% de todo o aplicativo.
As exclusões vigentes em `vitest.config.mts` foram preservadas:

| Exclusão | Evidência complementar |
| --- | --- |
| Convenções page/layout/loading/error/not-found | Guards HTTP, redirects e jornadas reais autenticadas |
| Componentes landing/brand e constants/brand | Landing desktop/mobile, navegação por âncoras e reduced motion |
| Componentes layout/providers | Cabeçalho, perfil e navegação autenticada |
| Componentes ui | Formulários, acessibilidade dos gráficos e interação real |
| Componentes ai-elements | Conversa persistida, streaming, retry e reload |
| Declarações e arquivos gerados | Tipos/build; sem exclusão adicional de lógica para compensar cobertura |

A validação local não comprova que secrets, proteção de branches ou o ambiente
GitHub já foram configurados. Essas configurações e o resultado da execução
remota devem ser conferidos separadamente.
