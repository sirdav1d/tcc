# Cobertura das tarefas do TCC

Última revisão local: 2026-10-15.

Este arquivo registra cobertura por evidência atual. O produto está em uma fase
gratuita, sem limites de acesso por consumo. Tokens, latência e custo estimado
de IA são métricas técnicas para operação e pesquisa.

## Decisões atuais

- Auth: Supabase Auth, sem Clerk.
- Banco: Supabase/PostgreSQL com baseline, migrations incrementais de
  alinhamento e hardening de mutações, e RLS forçada.
- Runtime: Node.js 24.18.1 e npm 11.16.0.
- IA: Vercel AI SDK v7 direto, com Groq principal e OpenRouter `:free` como
  fallback.
- Interface: feedback textual, CRM e barra de paciência, sem imagens ou avatares
  de personagens.
- Uso de IA: o resultado de uma simulação registra provider, modelo, tokens,
  TTFB e custo técnico estimado atomicamente, sem restringir simulações.
- Autoridade: `public.users` é a fonte única de tenant e papel; as mutações da
  interface são Server Actions e o SSE é a única exceção HTTP interna.
- Infraestrutura local: sem Docker e sem `supabase/config.toml` no repositório.
- Dependências: versões exatas, lockfile npm e overrides transitivos de
  `postcss` e `sharp` para manter o audit sem vulnerabilidades conhecidas.

## Status por tarefa

| Issue | Status | Evidência atual | Lacuna principal |
| --- | --- | --- | --- |
| SIR-85 | Done | Next.js App Router, Tailwind v4 e rotas principais em `src/app`. | Sem lacuna relevante de scaffold. |
| SIR-86 | Done | A baseline cria as nove tabelas multi-tenant e `20260801045440_remove_legacy_billing_and_align_ai_usage.sql` remove o legado do projeto anteriormente provisionado. | Sem lacuna relevante de schema no projeto hospedado. |
| SIR-87 | Done | Supabase SSR, Auth, callback sanitizado, perfis, papéis e guards. | Validar o callback com a URL final de produção. |
| SIR-88 | Done | RLS habilitada e forçada nas nove tabelas, grants mínimos e escrita de uso de IA somente por RPC autenticada. | Executar advisors após aplicar a baseline hospedada. |
| SIR-89 | Done | Landing B2B responsiva com cadastro gratuito, demonstração textual de chat e CRM, analytics e segurança multi-tenant. | Manter revisão visual e de copy. |
| SIR-93 | Done | Configuração comercial do tenant no dashboard. | Sem lacuna local relevante. |
| SIR-94 | Done | API de configuração usa Zod, exige admin e persiste por tenant. | Sem lacuna local relevante. |
| SIR-95 | Done | Onboarding transforma descrição livre em JSON estruturado e persiste a configuração. | Validar periodicamente com provider real. |
| SIR-96 | Done | Auditoria registra e apresenta alterações da configuração sem expor JSON bruto. | Sem lacuna local relevante. |
| SIR-97 | Done | Jornada persistida controla nível, fase e desbloqueio de boss. | O modo demo mantém seleção manual para testes isolados. |
| SIR-98 | Done | Nível 0 usa flashcards e associação local, sem chamar IA, e registra xAPI-SG. | Sem lacuna local relevante. |
| SIR-99 | Done | Níveis 1 a 5 e boss fights usam seed e variações anti-memorização. | Validar a variação percebida no browser. |
| SIR-100 | Done | Loop anti-chute exige duas vitórias consecutivas após derrota. | Validar também com provider real. |
| SIR-101 | Done | Progressão, encerramento de sessão e conclusão do Nível 5 são persistidos. | Ampliar cobertura com provider real. |
| SIR-102 | Done | Prompt combina tenant, nível, fase, DiSC, seed e objetivos pedagógicos. | Fazer validação comportamental com amostras reais. |
| SIR-103 | Done | SSE e saída parcial estruturada via AI SDK, com fallback gratuito. | Validar latência externa em produção. |
| SIR-104 | Done | Zod valida a saída estruturada do modelo. | Manter teste manual com provider real. |
| SIR-105 | Done | Barra de paciência acumula os deltas da sessão. | Validar comportamento em sessões reais. |
| SIR-106 | Done | Prompt injection é detectado, penalizado e não aciona o LLM. | Ampliar corpus conforme ataques observados. |
| SIR-107 | Done | `/sdr` reúne chat, CRM, progressão e barra de paciência sem camada visual de personagem. | Validar conversa completa com provider real. |
| SIR-108 | Done | Workspace consome SSE e diferencia streaming, erro e interrupção. | Validar UX com rede degradada. |
| SIR-109 | Done | Estado pedagógico é comunicado por texto e barra de paciência. | Validar acessibilidade dos estados dinâmicos. |
| SIR-110 | Done | CRM afeta o scoring, persiste estado e não envia valores brutos para xAPI-SG. | Validar uma conversa completa do Nível 5. |
| SIR-112 | Done | Taxonomia xAPI-SG versionada em `docs/xapi-sg-schema.md`. | Expandir somente quando surgirem eventos reais. |
| SIR-113 | Done | Telemetria e sessões são persistidas por tenant. | Revalidar periodicamente com volume maior. |
| SIR-114 | Done | Payloads xAPI-SG são estritos e vinculados ao usuário autenticado. | Sem lacuna local relevante. |
| SIR-115 | Done | Dashboard agrega jornada, sessões, telemetria e uso técnico de IA. | Comparativos avançados continuam fora do escopo. |
| SIR-116 | Done | Tokens, TTFB e custo estimado são persistidos por `record_ai_usage`. | Coletar amostra maior com providers reais. |
| SIR-118 | Done | Export acadêmico JSON/CSV exige admin e respeita filtros por tenant e período. | Validar com a amostra final do TCC. |

## Banco consolidado

Após todas as migrations, o schema contém:

- `tenants`
- `users`
- `tenant_config`
- `tenant_config_audit`
- `user_journey`
- `simulation_sessions`
- `telemetry_xapi`
- `ai_usage`

Também contém os helpers privados de autorização, o trigger de cadastro e o
RPCs `save_tenant_config_with_audit`, `complete_level_zero`,
`commit_simulation_outcome`, `record_crm_field_event` e `record_ai_usage`.
A migration `20261015041546_remove_tam_module.sql` remove o questionário de
aceitação tecnológica; sua aplicação remota permanece pendente. As tabelas
restantes usam RLS habilitada e forçada. A migration de hardening
revoga escrita direta do papel `authenticated`, valida ownership composto de
usuário e tenant e restringe as RPCs a `service_role`.

## Verificação local

```bash
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm run test:e2e
npm run test:authenticated
npm run build
```

O E2E comum sobe a aplicação em modo demo isolado. O smoke autenticado usa a UI
contra o Supabase real, cria dados identificáveis do teste e valida autenticação,
configuração do tenant, Nível 0, progressão, CRM, telemetria, uso técnico
de IA e export acadêmico; apenas o SSE de simulação permanece como contrato HTTP
interno observado. `test:coverage` gera `coverage/coverage-final.json` para o
Fallow; os helpers críticos de caminhos de auth e pedagogia têm mínimo de 90% de
linhas.

## Checklist de ambiente

| Área | Configuração | Critério de validação |
| --- | --- | --- |
| URL pública | `NEXT_PUBLIC_APP_URL` | Auth e links internos retornam ao domínio correto. |
| Supabase público | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Login e consultas autenticadas funcionam sem expor segredos. |
| Supabase administrativo | `SUPABASE_SERVICE_ROLE_KEY` | Usada somente por scripts e operações server-side autorizadas. |
| Schema | Baseline em `supabase/migrations` | Oito tabelas com RLS habilitada e forçada após aplicar todas as migrations. |
| IA live | `AI_LIVE_MODE` | `true` usa provider real; testes mantêm `false`. |
| Groq | `GROQ_API_KEY`, `GROQ_MODEL` | Uso real registra `provider=groq`. |
| OpenRouter | `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | O modelo de fallback termina em `:free`. |
| Custos técnicos | `AI_COST_*_USD_PER_1M` | Quando informados, o custo estimado acompanha os tokens registrados. |
| Validação acadêmica | Sessões e telemetria | O export contém evidências reais anonimizadas de treino e uso de IA. |

Exemplo mínimo de produção:

```env
NEXT_PUBLIC_APP_URL=https://seu-dominio.com
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key-server-only>
AI_LIVE_MODE=true
AI_MAX_OUTPUT_TOKENS=900
GROQ_API_KEY=<groq-key>
GROQ_MODEL=openai/gpt-oss-20b
OPENROUTER_API_KEY=<openrouter-key>
OPENROUTER_MODEL=openai/gpt-oss-20b:free
```
