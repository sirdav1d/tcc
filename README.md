# Serious Game SDR

Plataforma B2B multi-tenant para treinamento de SDRs com Serious Game, IA
generativa, telemetria xAPI-SG e dashboards de learning analytics. O acesso
atual é gratuito e irrestrito nesta fase.

## Stack

- Next.js App Router + React 19
- Tailwind CSS v4 + shadcn/ui + AI Elements
- Supabase Auth, PostgreSQL e RLS
- Vercel AI SDK v7, NVIDIA Nemotron 550B principal e fallbacks OpenRouter gratuito e Groq
- Vitest e Playwright

O design system segue a referência visual [Aelixa](https://aelixa.webflow.io/); os tokens e
as regras de aplicação estão em [docs/design-system.md](docs/design-system.md).
O nome do produto ainda não foi definido.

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

O override de `katex` corrige a versão usada por Streamdown e Mermaid.
Como `braces` ainda não tem release oficial corrigido para
[CVE-2026-93687](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), o projeto
fixa o fork `@dieub/braces-depth-guard@3.0.3-pn.3` sob o nome `braces` e usa
`$braces` para aplicar a mesma versão em toda a árvore. O fork limita o
aninhamento a 100 níveis e rejeita entradas acima desse limite. Os testes em
`tests/unit/braces-security.test.ts` verificam a rejeição de entradas profundas
e a compatibilidade de expansão dos padrões comuns. Revisar esse override
quando houver correção oficial.

## Variáveis de ambiente

Copie `.env.example` para `.env` e configure:

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
AI_LIVE_MODE=false
AI_MAX_OUTPUT_TOKENS=900
NVIDIA_API_KEY=
NVIDIA_MODEL=nvidia/nemotron-3-ultra-550b-a55b
OPENROUTER_API_KEY=
OPENROUTER_MODEL=nvidia/nemotron-3-super-120b-a12b:free
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
```

Com `AI_LIVE_MODE=true`, onboarding e simulador tentam NVIDIA → OpenRouter →
Groq, usando somente os provedores que possuem chave. Se todos falharem, o
fallback determinístico continua disponível. O Nível 0 permanece determinístico.
O Nemotron usa saída estruturada com raciocínio interno desativado para reservar
o limite de tokens à resposta. As chaves dos provedores são usadas apenas no servidor.
O fallback OpenRouter usa `nvidia/nemotron-3-super-120b-a12b:free`, com raciocínio
desativado. O Groq usa `openai/gpt-oss-20b` sem streaming na API, pois sua saída
estruturada exige resposta completa; o SDK adapta essa resposta ao fluxo do simulador.

## Supabase

O schema de instalação limpa está consolidado na baseline, seguida por
migrations incrementais de alinhamento, hardening e remoção:

```text
supabase/migrations/20260801003737_consolidated_baseline.sql
supabase/migrations/20260801045440_remove_legacy_billing_and_align_ai_usage.sql
supabase/migrations/20260811023337_harden_domain_mutations.sql
supabase/migrations/20261015041546_remove_tam_module.sql
```

A baseline cria dois enums e nove tabelas da aplicação, além de índices,
triggers, políticas RLS e privilégios mínimos. O cadastro provisiona um tenant
gratuito e o primeiro usuário como `admin`. Após todas as migrations, permanecem
oito tabelas: a última remove o questionário de aceitação tecnológica e seus registros. A migration de remoção ainda precisa
ser aplicada ao banco hospedado. O RPC `record_ai_usage` registra
provider, modelo, tokens, TTFB e custo técnico estimado sem limitar simulações.

A migration incremental remove tabelas, colunas, enum e funções remanescentes
de Stripe, assinatura e créditos, preservando tenants, usuários, configuração,
jornada, sessões e telemetria. Ela também substitui a assinatura antiga de
`record_ai_usage` pela versão gratuita usada pela aplicação.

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
NVIDIA/OpenRouter/Groq direto pelo AI SDK e a ausência de configuração do AI Gateway
da Vercel.

## Verificação

Para executar npm audit, lint, typecheck, testes unitários com cobertura e
Fallow audit em sequência, interrompendo na primeira falha:

```bash
nvm use
npm run check
```

O Fallow usa a cobertura gerada pelos testes para calcular o CRAP. O audit
avalia as alterações em relação à base Git detectada e bloqueia novos
findings; findings herdados são reportados separadamente. Para escolher
outra base, use `npm run fallow -- --base <ref>`.

As verificações também podem ser executadas separadamente:

```bash
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm run fallow
npm run test:e2e
npm run test:authenticated
npm run build
```

`test:e2e` valida a landing em desktop e mobile no modo demo isolado.
`test:authenticated` usa a interface contra o Supabase real para validar
autenticação, configuração do tenant, Nível 0 sem IA, CRM, loop anti-chute,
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
- `/api/admin/exports/academic?format=json|csv`: export acadêmico protegido
