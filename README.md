# Serious Game SDR

Plataforma B2B multi-tenant para treinamento de SDRs com Serious Game, IA
generativa, telemetria xAPI-SG e dashboards de learning analytics. O acesso
atual é gratuito e irrestrito nesta fase.

## Stack

- Next.js App Router + React 19
- Tailwind CSS v4 + shadcn/ui + AI Elements
- Supabase Auth, PostgreSQL e RLS
- Vercel AI SDK v7, Groq e OpenRouter gratuito como fallback
- Vitest e Playwright

## Rodar localmente

O projeto usa Node.js `24.18.1` e npm `11.16.0`, registrados em `.nvmrc` e
`package.json`. Com NVM instalado:

```bash
nvm use
npm ci
npm run setup:local
npm run dev
```

Sem variáveis do Supabase, o app roda em modo demo com dados locais. Com o
Supabase configurado, rotas privadas e APIs protegidas exigem uma sessão válida
do Supabase Auth. Não existe fallback silencioso para o usuário demo em
produção.

## Dependências

As dependências são fixadas em versões exatas e o `package-lock.json` deve ser
preservado. A matriz atual mantém deliberadamente:

- `@types/node` na linha 24, alinhada ao runtime do projeto.
- ESLint 9, enquanto os plugins usados por `eslint-config-next` não suportarem
  ESLint 10.
- TypeScript 6, enquanto o TypeScript-ESLint usado pelo Next não suportar
  TypeScript 7.

Os overrides de `postcss` e `sharp` corrigem vulnerabilidades transitivas da
versão atual do Next.js. Eles devem ser removidos somente quando o próprio
Next.js passar a resolver versões seguras desses pacotes. Para conferir a
árvore instalada e vulnerabilidades:

```bash
npm ls --all
npm audit
```

## Variáveis de ambiente

Copie `.env.example` para `.env.local` e configure:

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
AI_LIVE_MODE=false
AI_MAX_OUTPUT_TOKENS=900
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-oss-20b:free
```

## Supabase

O schema de instalação limpa está consolidado na baseline, seguida por uma
migration incremental que alinha bancos onde a versão antiga já havia sido
aplicada:

```text
supabase/migrations/20260801003737_consolidated_baseline.sql
supabase/migrations/20260801045440_remove_legacy_billing_and_align_ai_usage.sql
supabase/migrations/20260811023337_harden_domain_mutations.sql
supabase/migrations/20260906052559_personal_ai_usage_quota.sql
```

A baseline cria dois enums e nove tabelas da aplicação, além de índices,
triggers, políticas RLS e privilégios mínimos. O cadastro provisiona um tenant
gratuito e o primeiro usuário como `admin`. O consumo registra provider, modelo,
tokens, TTFB e custo técnico estimado, respeitando o limite mensal pessoal quando definido.

A migration incremental remove tabelas, colunas, enum e funções remanescentes
de Stripe, assinatura e créditos, preservando tenants, usuários, configuração,
jornada, sessões e telemetria. Ela também substitui a assinatura antiga de
`record_ai_usage` pela versão gratuita usada pela aplicação.

A migration de cota pessoal adiciona limite mensal por usuário, admissão
transacional antes de chamadas de IA, conciliação idempotente do consumo real e
o relatório pessoal exibido no Perfil. Ela deve ser aplicada depois das três
migrations anteriores.

As migrations de setembro posteriores a essa lista acrescentam ownership
composto, tentativas/turnos v2, CRM versionado, transições de jornada, relógio
passivo, aquecimento determinístico, analytics e snapshots acadêmicos. A ordem
completa é a ordem dos nomes em `supabase/migrations/`; não reinstale a baseline
em um banco já provisionado.

Uma sessão representa a tentativa pedagógica inteira, com vários turnos
confirmados e o mesmo CRM. Cada turno tem um UUID idempotente; cada chamada ao
provider, inclusive fallback, tem seu próprio consumo técnico. Sessões antigas
v1 permanecem históricas, sem inventar evidências v2. A avaliação `pedagogy-v2`
no servidor decide progressão com base nas evidências do nível; o provider
redige a resposta visível. O N0 prepara exemplos personalizados por IA, mas
flashcards e correção são determinísticos. Briefing e warmup N1–N5 não usam IA
nem pontuação. O boss N5 perde um ponto a cada dez segundos ativos no servidor,
inclusive com a aba fechada; a espera por um turno reservado/incerto pausa o
relógio. Veja [briefing](docs/briefing.md) e [conciliação de
consumo](docs/ai-usage-reconciliation.md).

RLS permanece habilitado e forçado em todas as tabelas públicas. Clientes
autenticados leem suas evidências, mas não recebem escrita direta nas tabelas de
domínio. A interface usa Server Actions que validam ator, tenant e papel; a
exceção HTTP para mutações da arena é o SSE de `/api/simulations/message`. As mutações
de configuração, Nível 0, CRM e resultado de simulação usam RPCs atômicas
`SECURITY INVOKER`, restritas ao `service_role`. Esse cliente administrativo é
`server-only` e é criado somente depois da autorização no servidor.

Este projeto não usa Docker nem mantém `supabase/config.toml`. O MCP hospedado
da Supabase fica configurado globalmente no Codex em `~/.codex/config.toml`.

Projeto Supabase alvo documentado:

```text
tcc-serious-game-sdr-fresh
ref: kdczrbrhykrsusohxbbo
region: sa-east-1
url: https://kdczrbrhykrsusohxbbo.supabase.co
```

A aplicação da baseline no projeto hospedado deve ocorrer somente após validar
a referência, a URL, o inventário e o histórico do projeto alvo. Para produção,
aplique a migration, configure as variáveis do ambiente e habilite o callback
de autenticação em `/auth/callback`.

## Readiness operacional

Administradores podem consultar pendências de configuração em:

```text
GET /api/admin/readiness
```

O check retorna apenas nomes de variáveis pendentes. Ele valida Supabase,
Groq/OpenRouter direto pelo AI SDK e a ausência de configuração do AI Gateway
da Vercel.

## Verificação

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run test:e2e
npm run test:authenticated
npm run test:database
npm ls --all
npm audit
npm audit --omit=dev
```

`test:e2e` valida a landing em desktop e mobile no modo demo isolado.
`test:authenticated` cria fixtures exclusivas por teste no **mesmo projeto Supabase
atual**. Valida autenticação, configuração, Perfil, N0 com provider HTTP sintético,
CRM, recuperação, uso técnico de IA e export acadêmico. Não executa seed nem
redefine contas existentes. `test:database` valida diretamente REST/Auth/RLS, sem
iniciar Next.js. Ambos exigem credenciais do projeto atual no harness servidor e:

```dotenv
E2E_ALLOW_MUTATIONS=true
E2E_SUPABASE_URL=https://SEU_REF.supabase.co
E2E_SUPABASE_PROJECT_REF=SEU_REF
```

A URL deve ser igual a `NEXT_PUBLIC_SUPABASE_URL`. Outro projeto é recusado;
credenciais `LOCAL_TEST_ADMIN_*` nunca são usadas pelos testes. Variáveis são
resolvidas na ordem: processo → `ENV_FILE` explícito → `.env.local` → `.env`.
Ao mudar a URL em uma camada, suas credenciais também precisam ser fornecidas.
O leitor preserva os escapes JSON produzidos pelo escritor, sem avaliar shell.

O manifesto em `test-results/fixtures/` contém somente UUIDs de recursos criados,
sem senhas ou chaves. Cleanup roda no encerramento de cada teste e só alcança
esses IDs; conserve o manifesto se houver falha ou interrupção para recuperação.
O seed manual `supabase:seed-admin` recusa usuário já existente.

IA real permanece opt-in por `RUN_LEVEL_ZERO_LIVE=true` ou
`RUN_CONFIG_CHAT_LIVE=true`; mantenha essas flags e `RUN_CONFIG_PERSISTENCE`
explicitamente falsas na bateria determinística. O harness usa instâncias Next
em :3200/:3201 e provider HTTP sintético em :3301 para exercitar N0 e conversas
completas sem chamadas externas. Os unitários do provider exercitam JSON, SSE,
atraso e erro. A integração
`AI_PROVIDER_BASE_URL` aceita apenas IP literal loopback em development/test,
bloqueia redirects e é proibida em production. Não configure essa variável no
ambiente publicado. Traces autenticados ficam desligados para evitar captura de
credenciais descartáveis. `test:coverage` gera `coverage/coverage-final.json`.

A [CI](docs/verification/ci-gates.md) separa jobs públicos dos jobs com secrets;
um PR verde sem auth/banco não certifica a suíte integral. Os thresholds de 90%
referem-se ao conjunto incluído no Vitest, com exclusões documentadas no mesmo
documento.

## Rotas principais

- `/`: landing page B2B
- `/auth`: login e cadastro com Supabase Auth
- `/dashboard`: analytics gerencial
- `/contexto-da-empresa`: contexto da empresa para personalizar os treinos; `/dashboard/configuracao` redireciona para este endereço
- `/sdr`: simulador com chat, paciência, CRM e boss fights
- `/perfil`: dados pessoais, senha e consumo individual de IA
- `/api/admin/exports/academic?format=json|csv`: export acadêmico protegido
