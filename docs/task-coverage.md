# Cobertura das tarefas do TCC

Última revisão local: 2026-09-07; bateria e limites nos
[gates de CI](verification/ci-gates.md).

Este arquivo registra cobertura por evidência atual. O produto está em uma fase
gratuita. O limite pessoal opcional restringe apenas novas chamadas de IA;
navegação, revisão e aquecimento permanecem disponíveis. Tokens, latência e
custo estimado de IA são métricas técnicas para operação e pesquisa.

## Decisões atuais

- Auth: Supabase Auth, sem Clerk.
- Banco: Supabase/PostgreSQL com baseline, migrations incrementais de
  alinhamento e hardening de mutações, e RLS forçada.
- Runtime: Node.js 24.18.1 e npm 11.16.0.
- IA: Vercel AI SDK v7 direto, com Groq principal e OpenRouter `:free` como
  fallback.
- Interface: feedback textual, CRM e barra de paciência, sem imagens ou avatares
  de personagens.
- Uso de IA: cada chamada registra provider, modelo, tokens reais, TTFB e custo
  técnico estimado; admissão pessoal e liquidação idempotente são separadas do
  commit pedagógico. Sessão, turno e chamada têm identidades distintas.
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
| SIR-88 | Done | RLS forçada, ownership composto e RPCs de domínio exclusivas do serviço, com validação de ator/tenant. | Advisor e ACL atuais no relatório final; Auth externo é registrado separadamente. |
| SIR-89 | Done | Landing B2B responsiva com cadastro gratuito, demonstração textual de chat e CRM, analytics e segurança multi-tenant. | Manter revisão visual e de copy. |
| SIR-93 | Done | Configuração comercial do tenant no dashboard. | Sem lacuna local relevante. |
| SIR-94 | Done | API de configuração usa Zod, exige admin e persiste por tenant. | Sem lacuna local relevante. |
| SIR-95 | Done | Onboarding transforma descrição livre em JSON estruturado e persiste a configuração. | Validar periodicamente com provider real. |
| SIR-96 | Done | Auditoria registra e apresenta alterações da configuração sem expor JSON bruto. | Sem lacuna local relevante. |
| SIR-97 | Done | Jornada persistida controla nível, fase e desbloqueio de boss. | O modo demo mantém seleção manual para testes isolados. |
| SIR-98 | Done | Nível 0 gera caso personalizado por IA; flashcards, associação e conclusão idempotente são determinísticos. Warmup N1–N5 não usa IA nem pontuação. | Providers reais são opt-in; suíte padrão usa provider sintético. |
| SIR-99 | Done | Níveis 1 a 5 têm catálogo/rubricas pedagogy-v2, fatos privados e evidência vinculada a turnos. | Catálogo delimitado; ampliar corpus com evidência de uso real. |
| SIR-100 | Done | Loop anti-chute exige duas vitórias consecutivas após derrota. | Validar também com provider real. |
| SIR-101 | Done | Progressão, encerramento de sessão e conclusão do Nível 5 são persistidos. | Ampliar cobertura com provider real. |
| SIR-102 | Done | Prompt combina tenant, nível, fase, DiSC, seed e objetivos pedagógicos. | Fazer validação comportamental com amostras reais. |
| SIR-103 | Done | SSE e saída parcial estruturada via AI SDK, com fallback gratuito. | Validar latência externa em produção. |
| SIR-104 | Done | Zod valida a saída estruturada do modelo. | Manter teste manual com provider real. |
| SIR-105 | Done | Paciência autoritativa por sessão e relógio passivo no boss N5; pausa durante turno, expiração idempotente e histórico preservado. | Calibração inicial de um ponto/10 segundos ativos requer avaliação pedagógica. |
| SIR-106 | Done | Prompt injection é detectado, penalizado e não aciona o LLM. | Ampliar corpus conforme ataques observados. |
| SIR-107 | Done | `/sdr` reúne chat, CRM, progressão e barra de paciência sem camada visual de personagem. | Validar conversa completa com provider real. |
| SIR-108 | Done | Workspace consome SSE e diferencia streaming, erro e interrupção. | Validar UX com rede degradada. |
| SIR-109 | Done | Estado pedagógico é comunicado por texto e barra de paciência. | Validar acessibilidade dos estados dinâmicos. |
| SIR-110 | Done | CRM possui CAS próprio, merge de campos e arquivo de rascunho; N5 exige handoff compatível com o caso. | E2E N1–N5 sintético; corpus de linguagem é delimitado. |
| SIR-112 | Done | Taxonomia xAPI-SG versionada em `docs/xapi-sg-schema.md`. | Expandir somente quando surgirem eventos reais. |
| SIR-113 | Done | Telemetria e sessões são persistidas por tenant. | Revalidar periodicamente com volume maior. |
| SIR-114 | Done | Payloads xAPI-SG são estritos e vinculados ao usuário autenticado. | Sem lacuna local relevante. |
| SIR-115 | Done | Dashboard agrega no banco sem truncamento; gaps v2 por sessão/critério, período São Paulo e cobertura legada explícita. | Progresso é estado atual; comparativos avançados continuam fora do escopo. |
| SIR-116 | Done | Admissão e settle idempotente preservam consumo por chamada, fallback e pendência; vínculo de turno/sessão. | Coletar amostra maior com providers reais. |
| SIR-117 | Done | Questionário TAM persiste respostas Likert por tenant. | Aplicar com participantes reais. |
| SIR-118 | Done | Export academic-v2 usa snapshot imutável e paginação com reconciliação, isolamento e proteção CSV; 2001 eventos/usos exercitados. | Dataset medido não certifica capacidade ilimitada; amostra final do TCC futura. |

## Banco consolidado

A baseline contém:

- `tenants`
- `users`
- `tenant_config`
- `tenant_config_audit`
- `user_journey`
- `simulation_sessions`
- `telemetry_xapi`
- `ai_usage`
- `tam_responses`

Também contém os helpers privados de autorização, o trigger de cadastro e o
RPCs `save_tenant_config_with_audit`, `complete_level_zero`,
`commit_simulation_outcome`, `record_crm_field_event` e `record_ai_usage`.
As migrations posteriores acrescentam `ai_generation_attempts`,
`simulation_turns`, contextos privados, conclusões N0/warmup e staging acadêmico.
RPCs legadas preservam histórico, sem ser autoridade para novos turnos v2.
Todas as tabelas públicas usam RLS habilitada e forçada. A migration de hardening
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
configuração do tenant, Nível 0, progressão, CRM, telemetria, TAM, uso técnico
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
| Schema | Baseline em `supabase/migrations` | Nove tabelas com RLS habilitada e forçada. |
| IA live | `AI_LIVE_MODE` | `true` usa provider real; testes mantêm `false`. |
| Groq | `GROQ_API_KEY`, `GROQ_MODEL` | Uso real registra `provider=groq`. |
| OpenRouter | `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | O modelo de fallback termina em `:free`. |
| Custos técnicos | `AI_COST_*_USD_PER_1M` | Quando informados, o custo estimado acompanha os tokens registrados. |
| Validação acadêmica | Participantes e TAM | O export preserva IDs e respostas TAM, incluindo comentários no JSON; exclui transcripts, CRM livre e extensões xAPI não autorizadas. Não é uma promessa de anonimização integral. |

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
