# cernify

Plataforma B2B multi-tenant para treinamento de SDRs com Serious Game, IA
generativa, telemetria xAPI-SG e dashboards de learning analytics. O acesso
atual é gratuito nesta fase.

## Stack

- Next.js App Router + React 19
- Tailwind CSS v4 + shadcn/ui + AI Elements
- Supabase Auth, PostgreSQL e RLS
- Vercel AI SDK v7, NVIDIA NIM principal, Groq e fallback OpenRouter gratuito
- Vitest

O design system segue a referência visual [Aelixa](https://aelixa.webflow.io/); os tokens e
as regras de aplicação estão em [docs/design-system.md](docs/design-system.md).
O nome do produto é **cernify**.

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

### Popular uma operação de demonstração

Com as migrations aplicadas e a chave de servidor configurada, informe o UUID
da empresa que receberá os dados. Primeiro confira o plano; depois aplique:

```bash
nvm use
npm run supabase:seed-operation -- --tenant <uuid-da-empresa>
npm run supabase:seed-operation -- --tenant <uuid-da-empresa> --apply
```

O seed preenche as vagas disponíveis até cinco vendedores, além do gestor,
com perfis em estágios diferentes e até 180 treinos distribuídos em 84 dias.
Inclui vitórias, derrotas, CRM, avaliações e telemetria para os indicadores.
Contas e dados existentes são preservados; não são enviados convites nem
gerados gastos ou consumo de IA. As contas fictícias não têm senha e usam
e-mails do domínio reservado `seed.cernify.example`.

As reexecuções completam registros pendentes sem duplicar ou atualizar os
anteriores. A data final padrão é ontem, no fuso `America/Sao_Paulo`; use
`--date YYYY-MM-DD` na primeira execução para fixar outra data histórica.
Depois, a data original é reutilizada. O script lê `.env`, `.env.local`,
`ENV_FILE` e variáveis do processo pela mesma resolução dos scripts locais.

Para recriar os dados depois de mudanças no gerador, inclua `--reset`. Ele remove
somente as contas fictícias do seed nessa empresa, com jornadas, treinos,
avaliações e telemetria delas, e recria tudo com a data final padrão ou a
informada em `--date`. Gestores e vendedores reais não são afetados.

Os dados são sintéticos e entram nos indicadores dessa empresa. São
identificados por `cernify-operation-v1` em `app_metadata.cernify_seed_id`
das contas, `simulation_sessions.attempt_seed`, `simulation_turns.evaluation.seedId`
e `telemetry_xapi.xapi_statement.result.extensions.seedId`.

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
NVIDIA_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
OPENROUTER_API_KEY=
OPENROUTER_MODEL=nvidia/nemotron-3.5-super-vl:free
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
CLOUDFLARE_API_KEY=
CLOUDFLARE_ACCOUNT_ID=
AI_GATEWAY_API_KEY=
```

Com `AI_LIVE_MODE=true`, a aplicação tenta NVIDIA NIM, Groq, Cloudflare Workers AI, OpenRouter
gratuito e Vercel AI Gateway gratuito, nessa ordem, com admissão e registro por chamada. A NVIDIA tem
dois modelos na mesma chave e a Groq tem três: o da variável e as reservas de
`src/constants/ai.ts`. O Qwen 3.8 da Groq é sempre a primeira reserva, antes do modelo da variável; ele aceita só
1.000 tokens de saída por minuto, então cada chamada dele pede menos. A Cloudflare tem
dois, no plano gratuito, com 10.000 neurons por dia somados: o GLM 4.7 fala pelo lead e o Gemma 4 julga. A reserva da NVIDIA entra depois da Groq, porque costuma ficar lenta junto
com o modelo principal. As avaliações dos Níveis 2 e 3 usam outra ordem: o Nemotron da NVIDIA e o do
OpenRouter julgam primeiro, depois os que acertaram mais nas medições (Qwen 3.8, `gpt-oss-120b`, Beam e Gemma 4), e por último
os que erraram mais (`gpt-oss-20b`, GLM 4.7 e Lightning). O OpenRouter tem três, só gratuitos (`:free`): um modelo
pago na variável é ignorado. A cota gratuita do OpenRouter é da conta, somada
entre os modelos: 50 chamadas por dia, ou 1000 depois de comprar 10 créditos. O
Vercel AI Gateway tem dois, também gratuitos, com um limite curto de chamadas
seguidas; os provedores deles podem guardar as conversas para melhorar os modelos. Um modelo que recusa a chamada (por exemplo, erro 429)
ou demora demais (12 segundos no modelo principal, 20 nos outros) vai para o fim da fila por 1 minuto, ou
pelo tempo que o provedor pedir, e a mesma mensagem segue no próximo. A troca é
automática e a pausa vale por instância do servidor. Se os provedores
falharem, a conversa sempre abre: nos Níveis 2 e 3 com um caso pronto de `src/constants/reserve-cases.ts`, e nos
Níveis 4 e 5 com o caso montado no servidor. Nos Níveis 1 a 3 as mensagens esperam a IA voltar; nos Níveis 4 e 5 o
lead responde com falas escritas do próprio caso (`src/helpers/game/opportunity-reserve.ts`). O Nível 0
pode usar IA para preparar exemplos, mas a correção e a progressão continuam determinísticas.
A NVIDIA usa streaming nativo com contagem de tokens e raciocínio desativado;
a saída estruturada do Groq usa resposta completa adaptada pelo SDK, com raciocínio baixo: no nível
padrão, ele gastava o limite de tokens e a resposta vinha cortada.
As chaves permanecem no servidor.

No Nível 1, o gestor cadastra os critérios do ICP (segmentos B2B/B2C, porte
mínimo opcional e até 3 red flags) no chat de "Contexto da empresa". O cenário
nasce deles, a IA classifica a mensagem do SDR e o lead só revela fatos
liberados; sem IA ao vivo o nível não roda. A conversa termina quando o lead
respondeu a todos os critérios ou na décima pergunta, sem contar a apresentação.
O SDR então decide em dois botões, qualificar ou desqualificar, e só o resultado
diz quais critérios o lead atende. Uma decisão escrita no chat antes disso gera
um aviso e não encerra a partida. Tenants criados ou semeados antes
dessa mudança não têm critérios: o gestor deve completá-los antes do início.

No Nível 2, o lead conversa livremente com o SDR e a IA ao vivo conduz a
conversa. O caso é montado pela IA a partir das "Dores resolvidas" cadastradas
pelo gestor; sem IA ao vivo o nível também não roda. Quando o resumo sai errado
ou incompleto, o aviso diz qual parte corrigir, e basta escrever só essa parte.

No Nível 3, o lead recebeu uma proposta e reclama de um ponto dela. O SDR acolhe,
descobre o motivo real e responde com uma das condições que o gestor cadastrou.

O Nível 4 junta os três anteriores em uma conversa só, com o mesmo lead: perfil,
problema e proposta. O servidor monta o caso inteiro antes da primeira mensagem,
sem IA: dor, orçamento, prazo, quem decide, objeção, motivo e condição que resolve
combinam entre si. A IA escreve só a voz do lead e lê as mensagens. O jogo diz
quando cada momento termina: aparecem os botões de qualificar ou desqualificar e,
depois, o de enviar a proposta. Em cada três vitórias da simulação, uma é com um
lead que a empresa não atende; no desafio, nunca.

O Nível 5 é o Nível 4 sem ajuda, com a passagem para o closer: o SDR preenche seis
campos do CRM durante a conversa, escreve um relatório de até 600 caracteres e
marca a reunião em um dos quatro horários do closer. O servidor confere o CRM e a
condição combinada; a IA lê o relatório, e só conta como inventado o que uma
segunda leitura confirma. São dois envios na simulação e um no desafio.

Quatro vitórias em simulações liberam o desafio dos Níveis 1, 2 e 3; três liberam o
do Nível 4, e duas, o do Nível 5. No Nível 1, a cada quatro simulações,
dois leads atendem ao ICP e dois não, em ordem sorteada.

As simulações dos Níveis 1 e 2 mostram o próximo passo e exemplos de pergunta.
No desafio do Nível 1, essa ajuda só começa na metade do tempo, e a resposta do
servidor não informa qual critério reprova o lead. Nos desafios dos Níveis 2 a 4, não há
sugestões em nenhum momento, e no Nível 5 não há nem na simulação.

## Supabase

O schema de instalação limpa está consolidado na baseline, seguida por
migrations incrementais de alinhamento, hardening e remoção:

```text
supabase/migrations/20260801003737_consolidated_baseline.sql
supabase/migrations/20260801045440_remove_legacy_billing_and_align_ai_usage.sql
supabase/migrations/20260811023337_harden_domain_mutations.sql
supabase/migrations/20260906052559_personal_ai_usage_quota.sql
supabase/migrations/20261015041546_remove_tam_module.sql
supabase/migrations/20261015050722_preserve_simulation_attempts.sql
supabase/migrations/20261015052524_reconcile_academic_exports_without_tam.sql
supabase/migrations/20261025180000_icp_criteria_level_one.sql
supabase/migrations/20261221120000_level_one_checklist_answers.sql
supabase/migrations/20261223190000_level_two_diagnosis.sql
supabase/migrations/20261223230000_level_two_notices_and_level_switch.sql
supabase/migrations/20261228100000_level_four_sale.sql
supabase/migrations/20261229100000_level_five_handoff.sql
supabase/migrations/20261230100000_level_two_impact_stage.sql
```

A baseline cria dois enums e nove tabelas da aplicação, além de índices,
triggers, políticas RLS e privilégios mínimos. O cadastro provisiona um tenant
gratuito e o primeiro usuário como `admin`. O consumo registra provider, modelo,
tokens, TTFB e custo técnico estimado, respeitando o limite mensal pessoal quando definido.
A remoção do TAM é preservada; a migration de reconciliação mantém analytics e
exportação compatíveis com as quatro fontes ativas. Nenhuma migration é aplicada
automaticamente ao banco hospedado durante um merge.

A migration incremental remove tabelas, colunas, enum e funções remanescentes
de Stripe, assinatura e créditos, preservando tenants, usuários, configuração,
jornada, sessões e telemetria. Ela também substitui a assinatura antiga de
`record_ai_usage` pela versão gratuita usada pela aplicação.

A migration de cota pessoal adiciona limite mensal por usuário, admissão
transacional antes de chamadas de IA, conciliação idempotente do consumo real e
o relatório pessoal. Na interface, o relatório e a edição do limite ficam
desativados até existir provedor próprio (ver `docs/backlog.md`). Ela deve ser
aplicada depois das três
migrations anteriores.

A migration de critérios do ICP adiciona `icp_criteria` ao contexto da empresa
e cria `admit_simulation_reply`, além de atualizar `save_tenant_config_with_audit` e o
trigger de snapshot. Contextos salvos antes dela não têm critérios e o
Nível 1 fica bloqueado (aviso na interface e trigger no banco) até o gestor
revisar o contexto no chat.

A migration de abertura pelo lead do Nível 1
(`20261101233406_level_one_lead_opening.sql`) faz a tentativa do Nível 1
começar com o relógio pausado e adiciona `prepare_simulation_opening` e
`commit_simulation_opening`. A reserva de turno é recusada até a abertura
existir, e a visão da tentativa mostra a abertura primeiro e oculta o papel do
lead enquanto a tentativa do Nível 1 está ativa. Aplique-a na mesma janela do
deploy do app: até os dois estarem no ar o Nível 1 não avança, e abas abertas
precisam ser recarregadas.

A migration `20261219200804_academic_export_level_one_opening.sql` associa o
consumo de IA à sessão v2 somente enquanto uma abertura do lead do Nível 1
estiver pendente. O snapshot acadêmico inclui o texto dessa abertura e mantém
o uso e custo de IA relacionado à tentativa; mensagens posteriores e texto
livre do CRM continuam fora da exportação.

A migration `20261223190000_level_two_diagnosis.sql` leva o Nível 2 para a
conversa livre com IA ao vivo. Ela recria as funções que aceitavam só o Nível 1
para aceitarem os Níveis 1 e 2: pausa do relógio, abertura do lead, recusa de
mensagens antes da abertura, custo da abertura na tentativa e a visão da
tentativa, que passa a trazer os quatro itens do diagnóstico. Tentativas do
Nível 2 que estavam em andamento não têm caso gravado e não podem continuar: a
migration as encerra como `abandoned`, com os campos que o botão de reiniciar
grava, e marca como `failed` os turnos pendentes delas. As mensagens ficam
salvas e a jornada não muda. A migration sobe junto com o app: com só uma das
duas no ar, apenas o Nível 2 deixa de funcionar.

A migration `20261223230000_level_two_notices_and_level_switch.sql` acrescenta
as mensagens rudes aos "Pontos de atenção" do resultado do Nível 2 e zera as
vitórias quando o gestor abre outro nível. O app funciona com ou sem ela. Suba o
app antes: a versão anterior recusa o resultado do Nível 2 com o campo novo.

As migrations `20261228100000_level_four_sale.sql` e
`20261229100000_level_five_handoff.sql` levam os Níveis 4 e 5 para a conversa livre:
abertura pelo lead, momento da venda na visão da tentativa, tempo do desafio por
nível, envio do relatório e fechamento do CRM. Cada uma encerra como `abandoned` as
partidas abertas do seu nível, sem mudar a jornada. As duas sobem junto com o app:
o código anterior não escreve a abertura desses níveis, e eles recusam mensagens até
o novo estar no ar.

A migration `20261230100000_level_two_impact_stage.sql` faz a visão da tentativa mostrar a
terceira etapa do Nível 2, "O que isso causa". Só uma função muda. Suba a migration antes do
app: a versão anterior funciona com ela, mas sem ela o Nível 2 novo nunca marca essa etapa.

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
nem pontuação. Cada tentativa sorteia um novo lead e não há mecânica de
paciência. O boss tem limite de 8 minutos de tempo ativo nos Níveis 1 a 3, 15 no Nível 4 e 20 no Nível 5, contado no servidor
inclusive com a aba fechada; a espera por um turno reservado/incerto pausa o
relógio, e o relógio de todos os níveis permanece pausado até a abertura do
lead ser confirmada.

RLS permanece habilitado e forçado em todas as tabelas públicas. Clientes
autenticados leem suas evidências, mas não recebem escrita direta nas tabelas de
domínio. A interface usa Server Actions que validam ator, tenant e papel; a
exceção HTTP para mutações da arena são os SSEs de `/api/simulations/message` e `/api/simulations/opening`. As mutações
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
as chaves de NVIDIA, Groq, OpenRouter e Vercel AI Gateway e se o modelo
configurado no OpenRouter é gratuito.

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
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run fallow
npm ls --all
npm audit
npm audit --omit=dev
```

`test:coverage` gera `coverage/coverage-final.json`. Os gates do Fallow ficam
em `AGENTS.md`; Fallow só deve ser executado quando houver pedido explícito de
análise.

## Rotas principais

- `/`: landing page B2B
- `/auth`: login e cadastro com Supabase Auth
- `/dashboard`: analytics gerencial
- `/contexto-da-empresa`: contexto da empresa para personalizar os treinos; `/dashboard/configuracao` redireciona para este endereço
- `/simulador`: simulador com chat, lead sorteado, CRM e boss fights com limite de tempo
- `/perfil`: dados pessoais, avatar e senha
- `/api/admin/exports/academic?format=json|csv`: export acadêmico protegido
