# Remediação dos fluxos SDR — Implementation Plan

> **For agentic workers:** Use `superpowers:executing-plans` para executar este plano tarefa por tarefa no checkout e branch atuais. Este documento é somente um plano; a execução das correções ainda não foi solicitada. Não criar worktrees, branches ou commits.

**Goal:** Corrigir os 20 defeitos da revisão de 15/10/2026 com o menor conjunto coerente de alterações, após a remoção do TAM.

**Architecture:** Preservar App Router, Server Actions, SSE, motor determinístico, clientes Supabase e RPCs existentes. Corrigir a causa na camada responsável. A única mudança estrutural necessária é distinguir a tentativa de seus envios: uma sessão conserva contexto e paciência; cada envio possui idempotência própria.

**Tech Stack:** Node.js `24.18.1`, npm `11.16.0`, Next.js `16.3.8`, React 19, TypeScript 6, Supabase/PostgreSQL, AI SDK 7, Zod, Vitest e Playwright.

**Spec:** `docs/briefing.md`, `AGENTS.md` e o contrato de correção abaixo. A remoção do TAM já foi implementada localmente e não integra as tarefas futuras.

## Global Constraints

- Trabalhar apenas no checkout e branch atuais; nunca fazer commits ou stage.
- Preservar `.env`, mudanças do usuário, versões exatas e `package-lock.json`.
- Markdown somente em `docs/`; respeitar `.gitignore`, sem force-add.
- Executar `nvm use` antes das validações; nunca usar Node.js 20.
- Testes somente em `tests/unit/` e `tests/e2e/`, sem assertions de copy, CSS ou snapshots visuais.
- Não executar Fallow nesta implementação, salvo pedido explícito de análise.
- Não reescrever migrations já aplicadas. Criar migrations com Supabase CLI.
- Não aplicar migrations, executar seed, redefinir senhas ou alterar dados remotos automaticamente.
- Não adicionar dependências, mover módulos ou criar abstrações que não resolvam um defeito listado.
- Manter RLS, autorização por `public.users`, RPCs server-only e gratuidade.
- Não usar a saída do LLM como autoridade para pontuação ou progressão.
- Consultar os guias relevantes em `node_modules/next/dist/docs/` antes de mudar contratos do Next.

## Contrato de correção

1. IDs do cliente nunca autorizam acesso ou substituição de ownership. Conflito de ID não pode alterar dono, estado, contexto ou telemetria da sessão existente.
2. `sessionId` identifica uma tentativa. `turnId` identifica um envio. Paciência inicial é `INITIAL_LEAD_PATIENCE`; continuações usam o estado persistido.
3. Persona, seed, histórico e CRM permanecem associados à tentativa. O modelo recebe histórico limitado, obtido no servidor, sem confiar em mensagens anteriores enviadas pelo browser.
4. Conclusão de uma simulação, derrota, mudança de nível ou entrada em outro desafio encerra a tentativa correspondente; a próxima começa com estado inicial próprio. Uma mensagem intermediária não troca a persona nem reinicia a paciência.
5. SDR pode executar transições legais de fase, sem escolher níveis arbitrários. Boss bloqueado continua bloqueado; recuperação exige duas vitórias consecutivas em tentativas distintas.
6. Briefing e aquecimento não chamam IA nem alteram paciência. Aquecimento usa os exercícios guiados existentes em `LEVELS.warmup`.
7. Aprovação depende da habilidade do nível e dos campos CRM obrigatórios. Pontuação de palavras-chave de outra habilidade não aprova um boss.
8. Associação do Nível 0 é respondida e calculada no servidor. Nenhuma nota pode ser fabricada pelo hook.
9. Extração incompleta ou indisponível nunca sobrescreve automaticamente o contexto comercial com um template genérico.
10. Métricas distinguem acertos de lacunas, medem primeiro conteúdo da IA e respeitam o período selecionado. Export preserva o ID das sessões.

## Review Focus

- UUID de outro usuário/tenant: rejeição antes de qualquer alteração, inclusive na action CRM (tarefas 1 e 2).
- Dois envios concorrentes, retry e mudança de fase durante streaming: sem duplicar resultado, regredir estado ou aplicar resultado a desafio diferente (tarefa 2).
- SDR real recém-saído do Nível 0: jornada completa sem seletores de administrador (tarefa 3).
- Provedor indisponível e ticket com separadores brasileiros: preservar configuração e interpretar o valor corretamente (tarefa 9).
- Apenas acertos e período histórico: não produzir gaps falsos ou gráfico vazio; export manter joins por sessão (tarefa 10).

## Cobertura dos defeitos

| ID | Defeito reproduzido | Tarefa |
| --- | --- | --- |
| E01 | Upsert pode reassociar sessão a outro ator | 1 |
| E02 | SDR fica preso no briefing | 3 |
| E03 | Demo não abre Nível 1 após concluir onboarding | 4 |
| E04 | Cliente controla paciência usada na avaliação | 2 |
| E05 | Mesma pergunta de dor vence bosses 1–5 | 5 |
| E06 | Cadastro sem sessão é enviado ao dashboard protegido | 7 |
| E07 | Editor remove espaços e quebras de linha durante digitação | 8 |
| E08 | Fallback do onboarding inventa contexto e pode salvá-lo | 9 |
| E09 | Ticket `R$ 25.000,00` vira `25` | 9 |
| E10 | Edições normais de CRM não geram eventos | 2 |
| E11 | IA não recebe o histórico exibido no chat | 2 |
| E12 | Derrota por injection não exige recuperação do boss | 5 |
| E13 | Injection média permite paciência zero sem derrota | 5 |
| E14 | Boss conclui com campos CRM obrigatórios ausentes | 5 |
| E15 | Nível 0 envia associação perfeita sem respostas | 6 |
| E16 | Aquecimento usa IA aberta e penaliza paciência | 3 |
| E17 | Técnica bem executada aparece como gap | 10 |
| E18 | TTFB é capturado antes da chamada à IA | 10 |
| E19 | Gráfico histórico usa a semana atual | 10 |
| E20 | Export perde o identificador das sessões | 10 |

## Tarefa 1 — Bloquear reassociação de sessão

**Files:** `src/lib/supabase/mutation-store.ts`, `tests/unit/supabase-mutation-store.test.ts`, `tests/unit/simulation-turn.test.ts`, `tests/unit/crm-actions.test.ts`.

**Interfaces:** Manter a assinatura atual de `ensureSimulationSession(actor, input): Promise<PersistenceResult>` nesta tarefa; a tarefa 2 ampliará o retorno para incluir o estado persistido.

- [ ] Escrever regressões: ID de sessão de outro tenant e de outro usuário do mesmo tenant retorna falha; sessão original conserva todos os campos; conflito não faz `UPDATE` nem `upsert`.
- [ ] Executar `npm test -- tests/unit/supabase-mutation-store.test.ts tests/unit/simulation-turn.test.ts tests/unit/crm-actions.test.ts`; confirmar a falha das novas regressões.
- [ ] Trocar o `upsert` por `insert`. Somente erro `23505` permite consultar a linha com filtros simultâneos por ID, tenant e usuário. Retornar a sessão existente apenas se pertence ao ator e está ativa; qualquer outro caso falha sem escrita. Propagar demais erros.
- [ ] Cobrir criação concorrente do mesmo ID por seu dono: uma inserção vence e a outra recupera a linha existente; nenhum estado é reinicializado.
- [ ] Reexecutar os testes e revisar o diff. Não criar uma nova RPC para um fluxo resolvido pelo insert atômico e consulta escopada.

## Tarefa 2 — Conservar tentativa, estado e conversa

**Files:** `src/lib/supabase/mutation-store.ts`, `src/lib/supabase/read-store.ts`, `src/lib/simulation/run-turn.ts`, `src/lib/ai/simulator.ts`, `src/helpers/ai/prompts.ts`, `src/actions/crm.ts`, `src/lib/validation/simulation.ts`, `src/hooks/use-simulation-session.ts`, `src/components/simulation/simulation-workspace.tsx`, `src/constants/game.ts`, `src/types/domain.ts` e `src/app/api/simulations/message/route.ts`.

**Migration:** Criar com `supabase migration new preserve_simulation_attempts`. Adicionar `state_version integer not null default 0` e `message_history jsonb not null default '[]'` a `simulation_sessions`. Remover somente o índice único `ai_usage_session_id_unique_idx`; preservar o índice normal de sessão já existente. Reutilizar `ai_usage.id` como `turnId`, sem criar tabela ou coluna de idempotência duplicada.

**Tests:** `simulation-turn.test.ts`, `supabase-mutation-store.test.ts`, `supabase-read-store.test.ts`, `supabase-atomic-functions.test.ts`, `simulation-workspace.test.tsx`, `use-simulation-session.test.tsx`, `crm-actions.test.ts`, `simulator-authority.test.ts` e `simulation-message-route.test.ts`, em `tests/unit/`.

**Interfaces:**
- `SimulationTurnInput` recebe `sessionId`, `turnId`, mensagem e contexto de nível/fase; eliminar `currentPatience` e `journey` como fontes de estado autenticado.
- Criar `StoredSimulationSession` em `src/types/domain.ts`, com estado, versão, histórico e contexto privado da tentativa. Retornar ao cliente apenas os campos necessários; nunca expor seed, restrições ocultas ou contexto privado da persona.
- `ensureSimulationSession` retorna também o estado criado/recuperado. Usar esse retorno na simulação e no CRM, sem consultas duplicadas.
- Substituir `hasRecordedAiUsageForSession` por `hasRecordedSimulationTurn(actor, sessionId, turnId)`; ownership e sessão continuam obrigatórios.
- `commitSimulationOutcome` conserva seus argumentos de topo; transportar versão esperada em `p_session.expected_state_version`, snapshot da jornada em `p_session.expected_journey` e `turnId` em `p_usage.id`. O snapshot contém `current_level`, `phase`, `recovery_wins_needed`, `consecutive_simulation_wins`, `boss_fights_unlocked` e `completed_levels`, todos obtidos no servidor.

- [ ] Escrever regressões para duas mensagens na mesma tentativa: mesmo ID/seed/persona; segunda avaliação usa a paciência persistida; alteração de paciência no payload não muda o resultado; segundo prompt contém a fala anterior.
- [ ] Escrever regressões de idempotência: mesmo `turnId` não duplica uso, telemetria ou vitória; dois `turnId` diferentes na mesma sessão são permitidos; versão antiga falha sem efeitos parciais.
- [ ] Confirmar RED com `npm test -- tests/unit/simulation-turn.test.ts tests/unit/simulation-workspace.test.tsx tests/unit/supabase-mutation-store.test.ts`.
- [ ] Fazer a RPC `commit_simulation_outcome` bloquear a sessão, conferir ownership, estado ativo e versão esperada antes de escrever. Bloquear também a linha da jornada e comparar seus seis campos ao snapshot esperado, rejeitando alteração concorrente antes de qualquer escrita. Inserir `ai_usage.id = turnId`, atualizar sessão/jornada/telemetria e incrementar versão na mesma transação. Manter `SECURITY INVOKER`, search_path vazio e grants somente à service role.
- [ ] Ajustar a RPC `record_crm_field_event` para alterar somente CRM e seus eventos. Não reiniciar paciência, status, seed ou persona; validar e incrementar a versão. Preservar o comportamento seguro do RPC legado `record_ai_usage`, sem permitir que seu caminho contorne a idempotência dos envios.
- [ ] Obter paciência, histórico e persona do estado retornado pelo banco. Uma tentativa nova começa no valor constante do servidor; nenhuma edição de CRM altera esse valor.
- [ ] Acrescentar as falas do usuário e do lead ao histórico somente após commit. Enviar ao modelo no máximo `MAX_SIMULATION_HISTORY_MESSAGES = 20` mensagens, mantendo pares completos; criar a constante em `src/constants/game.ts`. Reutilizar os builders de prompts e o SDK existente.
- [ ] Conservar `sessionId` entre mensagens intermediárias; gerar `turnId` por envio. Encerrar e abrir tentativa nova após vitória de simulação, derrota ou troca de desafio. Não contar duas mensagens de uma mesma tentativa como duas vitórias de recuperação.
- [ ] No CRM, alocar ID na primeira edição. Manter alterações durante streaming numa fila local por campo; sincronizar antes do próximo envio e após a resposta, usando a versão retornada. Cobrir edição antes, durante e depois de resposta bem-sucedida, sem exigir clique em reiniciar.
- [ ] Impedir que resposta antiga ou interrompida substitua o estado de uma tentativa nova. Revalidar mudanças de fase concorrentes no commit; reusar os controles de abort existentes.
- [ ] Executar todos os testes listados e testar a migration em banco isolado autorizado. Não aplicar ao projeto hospedado por conta própria. Essa mudança de schema é necessária para corrigir continuidade e idempotência conjuntamente; mudar só `clearSessionId` faria a segunda mensagem receber 409.

## Tarefa 3 — Liberar fases legais para SDR e isolar aquecimento

**Files:** `src/components/simulation/simulation-workspace-panels.tsx`, `src/components/simulation/simulation-workspace.tsx`, `src/actions/game.ts`, `src/helpers/game/pedagogy.ts`, `src/lib/simulation/run-turn.ts` e `src/lib/ai/simulator.ts`.

**Tests:** `tests/unit/game-actions.test.ts`, `tests/unit/simulation-workspace.test.tsx`, `tests/unit/simulation-turn.test.ts`, `tests/unit/simulator-authority.test.ts` e `tests/e2e/authenticated-smoke.spec.ts`.

**Interfaces:** Adicionar `canTransitionPhase(journey: UserJourney, nextPhase: GamePhase): boolean` ao helper pedagógico; `setPhaseAction` usa esse contrato para SDR. Manter override de nível do administrador.

- [ ] Testar SDR em briefing com ação disponível, passagem por aquecimento e simulação, acesso ao boss somente desbloqueado e retorno à recuperação após derrota. Confirmar RED.
- [ ] Manter seleção arbitrária de nível restrita a admin/demo. Expor ao SDR CTAs para briefing → warmup → simulation; simulation → boss somente desbloqueado; permitir voltar à revisão sem liberar nível ou boss. Validar as mesmas regras no servidor.
- [ ] Renderizar os exercícios existentes em `LEVELS.warmup` como atividade guiada, com respostas locais de treino e ação de continuar. Não criar um segundo catálogo de textos ou nova pontuação para aquecimento.
- [ ] Recusar mensagens abertas em briefing/warmup antes de criar sessão ou chamar IA. Durante essas fases, não usar a barra de paciência como avaliação.
- [ ] Adicionar prova de jornada com papel `sdr`, além do admin existente. Testar que aquecimento produz zero chamadas ao modelo, zero uso de IA e nenhuma alteração de paciência/jornada por chat.
- [ ] Executar os testes focados. Reutilizar os componentes atuais; não redesenhar a arena.

## Tarefa 4 — Fazer a demo continuar após o Nível 0

**Files:** `src/components/simulation/level-zero-modal-experience.tsx`, `src/app/(private)/sdr/page.tsx`, `src/hooks/use-simulation-session.ts`, `src/components/simulation/simulation-workspace.tsx`, `src/lib/validation/simulation.ts` e `src/constants/game.ts`.

**Tests:** `tests/unit/level-zero-modal-experience.test.tsx`, `tests/unit/sdr-page.test.tsx`, `tests/unit/use-simulation-session.test.tsx`, `tests/e2e/landing.spec.ts`.

**Interfaces:** Passar `demoMode` ao wrapper existente. O callback do onboarding recebe e usa `UserJourney`; o hook da arena recebe um booleano de modo demo para persistência local.

- [ ] Testar conclusão real do onboarding demo → arena N1, sem nova tela de boas-vindas; recarregamento na mesma aba conserva a jornada. Confirmar RED.
- [ ] No modo autenticado, manter refresh após persistência. No demo, usar a jornada retornada para renderizar a arena e salvá-la em `sessionStorage` sob uma chave versionada em constants. Restaurar somente após montagem; definir `demoJourneySchema` no módulo de validação existente e usar fallback seguro para dados inválidos.
- [ ] Persistir alterações posteriores da jornada demo pelo hook existente; nunca ler esse armazenamento para autorizar ou pontuar usuários autenticados. Não acrescentar fallback demo em produção.
- [ ] Executar os testes e o E2E demo completo, incluindo reload. Evitar provider global para estado restrito à página SDR.

## Tarefa 5 — Corrigir critérios de vitória, CRM e injection

**Files:** `src/helpers/game/pedagogy.ts` e `src/helpers/game/crm.ts`.

**Tests:** `tests/unit/pedagogy.test.ts`, `tests/unit/simulator-authority.test.ts`, `tests/unit/game-actions.test.ts` e casos de recuperação em `tests/unit/simulation-turn.test.ts`.

**Interfaces:** Preservar `evaluateSdrInput` e `applyOutcomeToJourney`. Reutilizar `LEVELS[levelId].evaluatedSkills` e `getRequiredCrmFields`; não criar outro motor de scoring.

- [ ] Testar a pergunta de dor da revisão nos cinco bosses: aprovação somente onde demonstra a habilidade exigida. Testar separadamente uma abordagem válida para cada nível. Confirmar RED.
- [ ] Condicionar vitória de simulação e boss à habilidade esperada do nível; palavras de outra técnica podem gerar feedback, mas não liberam avanço. Avaliar com os critérios já declarados em `LEVELS`, mantendo o LLM sem autoridade sobre progresso.
- [ ] Exigir todos os campos CRM obrigatórios para concluir boss: N4 sem autoridade/próximo passo falha; N5 sem `scheduledAt` falha. Preservar penalidade gradual durante a conversa.
- [ ] Processar derrota no boss antes do retorno específico de injection. Injection alta deve bloquear boss, zerar sequência e exigir duas vitórias consecutivas.
- [ ] Calcular paciência resultante também no caminho de injection; `currentPatience <= 20` deve encerrar, independentemente da severidade. Teste exato: paciência 25 e injection média → 0 e `gameOver: true`.
- [ ] Reexecutar casos positivos/negativos e recuperação de duas tentativas distintas. Não alterar thresholds ou adicionar novas técnicas sem necessidade.

## Tarefa 6 — Medir a associação do Nível 0

**Files:** `src/hooks/use-level-zero-progress.ts`, `src/components/simulation/level-zero/crm-step.tsx`, `src/lib/validation/simulation.ts`, `src/actions/game.ts` e `src/helpers/game/level-zero.ts`.

**Tests:** `tests/unit/use-level-zero-progress.test.tsx`, `tests/unit/level-zero-onboarding-ui.test.tsx`, `tests/unit/game-actions.test.ts`, `tests/e2e/authenticated-smoke.spec.ts` e o E2E demo.

**Interfaces:** Reutilizar `scoreLevelZeroMatches(answers: Record<string, string>)`. O payload de conclusão recebe `matchAnswers`, não uma nota confiada ao cliente. A action calcula `matchScore` para a telemetria.

- [ ] Testar que virar todos os cards sem respostas não conclui; associação incompleta/incorreta não produz nota perfeita; payload com nota inventada não substitui as respostas. Confirmar RED.
- [ ] Acrescentar a associação ao passo CRM existente, usando `LEVEL_ZERO_MATCHES`; manter respostas no hook. Exigir as quatro corretas antes da conclusão.
- [ ] Validar IDs e valores no schema e recalcular a nota na action com o helper existente. Usar essa nota real na persistência e nos eventos.
- [ ] Executar testes e completar a atividade pela UI. Manter Nível 0 determinístico e sem IA; não criar um novo modal ou subsistema.

## Tarefa 7 — Tratar confirmação de cadastro e callback

**Files:** `src/actions/auth.ts`, `src/components/auth/auth-form.tsx` e `src/app/(public)/auth/callback/route.ts`.

**Tests:** `tests/unit/auth-actions.test.ts`, `tests/unit/auth-form.test.tsx`, `tests/unit/auth-callback-route.test.ts`.

**Interfaces:** Ampliar `AuthActionState` com `confirmationRequired?: boolean`. Reutilizar `sanitizeNextPath` para o destino após autenticação.

- [ ] Testar `signUp` com usuário e sessão nula: nenhuma navegação privada e indicação de confirmação; com sessão válida: destino permitido. Confirmar RED.
- [ ] Ler `data.session` na action. Retornar confirmação pendente quando não há sessão; só redirecionar para conteúdo privado quando autenticado. Preservar `next` sanitizado no callback.
- [ ] Exibir estado acessível de confirmação no formulário. Tratar erro de troca de código no callback com retorno ao acesso e estado de erro, sem fingir autenticação bem-sucedida.
- [ ] Executar os testes sem enviar e-mails ou criar contas reais.

## Tarefa 8 — Preservar texto durante a edição

**Files:** `src/components/admin/tenant-config-editor.tsx`.

**Tests:** `tests/unit/tenant-config-form.test.tsx`, usando o editor real neste cenário.

**Interfaces:** Preservar `TenantConfig` e `saveTenantConfigAction`. Continuar usando `splitTenantConfigLines` somente ao concluir a edição de um campo, não a cada tecla.

- [ ] Escrever teste de digitação sequencial de frase com espaço e de dois itens separados por Enter; verificar o payload salvo, não a redação do label. Confirmar RED.
- [ ] Manter strings locais para dores, objeções e critérios no editor e atualizar arrays normalizados no blur. Atualizar esses rascunhos quando uma extração substituir a configuração. Não espalhar estado de formulário por outras camadas.
- [ ] Testar clicar em Salvar com textarea focado: blur deve fornecer os valores finais antes do save. Executar teste de integração do formulário; não mover o botão nem reestruturar o layout.

## Tarefa 9 — Tornar extração incompleta segura e interpretar ticket

**Files:** `src/lib/ai/onboarding.ts`, `src/actions/onboarding.ts`, `src/components/admin/tenant-config-form.tsx`, `src/helpers/tenant-config/format.ts` e `src/lib/validation/tenant-config.ts` somente se necessário ao contrato parcial.

**Tests:** `tests/unit/ai-onboarding.test.ts`, `tests/unit/onboarding-actions.test.ts`, `tests/unit/tenant-config-form.test.tsx` e `tests/unit/tenant-config-format.test.ts`.

**Interfaces:** `extractTenantConfigFromText` retorna uma união: `{ mode: "extracted"; config: TenantConfigPayload }` ou `{ mode: "needs-review"; config: Partial<TenantConfigPayload> }`. A action persiste apenas o primeiro ramo validado; o segundo retorna preview para revisão manual.

- [ ] Testar todos os providers falhando: nenhuma gravação automática e configuração existente preservada. Descrições de setores distintos não devem virar o mesmo contexto inventado. Confirmar RED.
- [ ] Remover os valores comerciais fixos do fallback. Extrair apenas campos explicitamente identificáveis e marcar revisão necessária; mesclar somente esses campos na interface, sem apagar ICP, dores e objeções existentes.
- [ ] Manter o caminho de extração estruturada validado. O formulário deve informar revisão necessária e permitir salvar manualmente os campos completos pelas actions atuais.
- [ ] Adicionar `parseBrazilianTicket(value: string): number | undefined` a `src/helpers/tenant-config/format.ts`. Casos: `42000` → 42000; `25.000` e `25.000,00` → 25000; `25,50` → 25.5; texto sem número → undefined. Não converter ausência em ticket arbitrário.
- [ ] Usar esse helper no fallback, preservando as tentativas NVIDIA → OpenRouter → Groq. Executar os testes sem chamar providers reais.

## Tarefa 10 — Corrigir métricas e exportação

**Files:** `src/lib/ai/simulator.ts`, `src/lib/simulation/run-turn.ts`, `src/app/api/simulations/message/route.ts`, `src/helpers/analytics/snapshot.ts`, `src/lib/supabase/analytics-store.ts`, `src/helpers/analytics/source-rows.ts`, `src/helpers/academic/export.ts`, `src/lib/telemetry/xapi.ts` e `src/types/domain.ts` apenas para contratos compartilhados necessários.

**Tests:** `tests/unit/simulation-turn.test.ts`, `tests/unit/simulation-message-route.test.ts`, `tests/unit/analytics-export.test.ts`, `tests/unit/analytics-source-rows.test.ts`, `tests/unit/supabase-analytics-store.test.ts`, `tests/unit/analytics-filters.test.ts` e `tests/unit/telemetry.test.ts`.

**Interfaces:** `buildLiveAnalyticsSnapshot` recebe o `AnalyticsDateRange` resolvido como argumento adicional opcional, preservando callers existentes. `AnalyticsSources.sessions` e `SessionSourceRow` conservam `sessionId`/`id`. O resultado SSE usa a mesma medição final persistida, sem sobrescrevê-la pelo tempo do evento meta.

- [ ] Escrever quatro regressões e confirmar RED: acerto de objeção não gera gap; primeiro parcial aos 1000 ms e conclusão aos 2000 ms persiste TTFB 1000 ms; período de agosto mostra sua sessão de paciência 92; JSON/CSV preservam ID da sessão junto do uso e eventos.
- [ ] Medir primeiro conteúdo validado no callback parcial da IA; se não houver parcial, usar chegada da resposta final. O evento SSE meta pode informar preparação separadamente, mas não definir TTFB da IA. Testar provider inicial falhando e fallback respondendo, além do caminho determinístico.
- [ ] Em `buildGaps`, contar falhas observáveis, não qualquer técnica mencionada. Consolidar eventos de uma avaliação por `turnId`, transportando esse identificador nas extensões xAPI e permitindo UUID opcional no schema estrito. Para registros históricos sem `turnId`, agrupar por `sessionId`, que no contrato antigo identificava um único envio; quatro verbos de um mesmo resultado não equivalem a quatro avaliações. Manter eventos CRM de campos obrigatórios ausentes/limpos com sua semântica própria.
- [ ] Construir os buckets diários pelo intervalo selecionado, incluindo somente datas desse intervalo. Sem limites explícitos, usar os últimos sete dias. Para limites parciais, derivar o outro extremo das sessões retornadas; não rotular data histórica como Hoje. Usar UTC consistentemente com os filtros.
- [ ] Selecionar `simulation_sessions.id`, mapear para `sessionId` e preencher `session_id` nas linhas de sessão do CSV. Atualizar fixtures e contratos sem reintroduzir TAM.
- [ ] Executar os testes focados. Não acrescentar gráficos, dashboards ou métricas novas. Paginação/capacidade não foi comprovada como falha atual e permanece fora deste diff.

## Validação integrada e entrega

- [ ] Para cada tarefa, observar RED, implementar o caminho causal mínimo, observar GREEN e revisar `git diff --check`.
- [ ] Executar `nvm use`, `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm run build` e `npm run test:e2e`.
- [ ] Manter cobertura mínima configurada em 90% de statements, branches, functions e lines; não baixar thresholds para acomodar alterações.
- [ ] No E2E demo, concluir N0 e entrar na arena. No autenticado, testar papel SDR, fases, recuperação em tentativas distintas, CRM e export. Não depender apenas do admin nem de navegação inicial.
- [ ] Antes do smoke remoto, fornecer ambiente de teste dedicado com credenciais existentes e inventário/migrations verificados. Não executar `setup:local`/seed no ambiente atual: o comando pode alterar credenciais e dados reais.
- [ ] Aplicar migrations somente no alvo explicitamente autorizado e com procedimento de recuperação. Registrar validação local separadamente de migração aplicada, jornada autenticada e provider real.
- [ ] Relatar arquivos alterados, comandos/resultados e limites; deixar tudo local, sem commit, stage, publicação ou troca de branch.

## Estado ao criar este plano

- Remoção local do TAM: rota, navegação, action, formulário, validação, persistência, fontes/colunas de export e cenários exclusivos removidos.
- Migration local criada: `supabase/migrations/20261015041546_remove_tam_module.sql`; remove somente a tabela do questionário, sem CASCADE. Não aplicada remotamente.
- Migrations anteriores e planos antigos permanecem como histórico; referências históricas não representam um módulo ativo.
- As 20 correções acima continuam pendentes. A remoção do TAM não constitui correção dos demais defeitos.
