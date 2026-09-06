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
npm install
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

RLS permanece habilitado e forçado em todas as tabelas públicas. Clientes
autenticados leem suas evidências, mas não recebem escrita direta nas tabelas de
domínio. A interface usa Server Actions que validam actor, tenant e papel; o
único contrato HTTP interno é o SSE de `/api/simulations/message`. As mutações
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
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm run test:e2e
npm run test:authenticated
npm run build
```

`test:e2e` valida a landing em desktop e mobile no modo demo isolado.
`test:authenticated` usa a interface contra o Supabase real para validar
autenticação, configuração do tenant, Perfil, Nível 0 sem IA, CRM, loop anti-chute,
uso técnico de IA e export acadêmico. Ele observa apenas o SSE da simulação como
contrato HTTP interno e força o fallback determinístico para não chamar
provedores externos. `test:coverage` gera `coverage/coverage-final.json`, usado
como entrada da análise Fallow.

## Rotas principais

- `/`: landing page B2B
- `/auth`: login e cadastro com Supabase Auth
- `/dashboard`: analytics gerencial
- `/dashboard/configuracao`: configuração comercial do tenant
- `/sdr`: simulador com chat, paciência, CRM e boss fights
- `/perfil`: dados pessoais, senha e consumo individual de IA
- `/api/admin/exports/academic?format=json|csv`: export acadêmico protegido
