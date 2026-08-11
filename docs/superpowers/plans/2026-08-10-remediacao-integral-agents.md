# Plano de implementação para conformidade integral com o AGENTS.md

> **Execução:** usar a skill `superpowers:executing-plans`, permanecer no workspace
> atual e executar as tarefas em ordem. Este plano não autoriza commits, worktrees
> nem mutações no projeto Supabase hospedado antes do checkpoint remoto da Tarefa 14.

**Objetivo:** eliminar os desvios de segurança, arquitetura, validação, qualidade e
dependências encontrados na auditoria integral da codebase, preservando o produto e
os contratos acadêmicos do Serious Game SDR.

**Arquitetura-alvo:** Server Components continuam responsáveis por leituras de
página; mutações internas passam por Server Actions autenticadas; o Route Handler de
mensagens permanece apenas porque fornece SSE; integrações Supabase ficam em `src/lib`;
regras determinísticas ficam em `src/helpers`; todas as mutações relevantes são
executadas no servidor com uma chave service-role nunca exposta ao cliente; operações
que alteram vários registros são atômicas no PostgreSQL.

**Stack:** Node.js 24.18.1, npm 11.16.0, Next.js 16.2.12, React 19.2.8,
TypeScript 6.0.3, Supabase/PostgreSQL 17, Zod 4.4.3, Vitest 4.1.10,
Playwright 1.62.1 e Fallow 2.102.0.

---

## Estado confirmado em 10 de agosto de 2026

### Validações locais

- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` e
  `npm run test:e2e` passam.
- A suíte unitária possui 22 arquivos e 99 testes; a suíte E2E padrão executa apenas
  os dois cenários públicos de `landing.spec.ts`.
- O E2E autenticado está separado em `playwright.auth.config.ts`, prepara dados e
  ainda testa Route Handlers que serão substituídos por Server Actions.
- O Fallow reporta nota 84,6/B, 2 arquivos sem uso, 33 exports sem uso, 3 tipos sem
  uso, 25 famílias de duplicação, 704 linhas duplicadas e 23 funções acima de pelo
  menos um limite de complexidade/CRAP.
- `npm audit --audit-level=low` falha por quatro nós vulneráveis: `nanoid@3.3.16`
  via `postcss@8.5.25`, `mermaid@11.16.0`, `dompurify@3.4.12` e `hono@4.12.33`.
- `AGENTS.md` registra Next.js 16.2.9, mas a matriz instalada e validada está em
  Next.js/eslint-config-next 16.2.12.

### Supabase hospedado

- Projeto confirmado pelo MCP: `kdczrbrhykrsusohxbbo`, nome
  `tcc-serious-game-sdr-fresh`, região `sa-east-1`, estado `ACTIVE_HEALTHY`.
- Consulta real confirmada em PostgreSQL 17.6; não foi necessário restaurar o projeto.
- Migrações remotas presentes: `20260801003737_consolidated_baseline` e
  `20260801045440_remove_legacy_billing_and_align_ai_usage`.
- As nove tabelas públicas estão vazias e com RLS habilitada. As migrations locais
  também exigem `FORCE ROW LEVEL SECURITY`.
- Advisor de segurança: `public.record_ai_usage(...)` é `SECURITY DEFINER` e pode
  ser executada por `authenticated`.
- Advisor de segurança: proteção de senhas vazadas está desativada.
- Os avisos de índices sem uso são apenas informativos neste momento: com todas as
  tabelas vazias, não existe carga representativa para justificar remoção.

## Critérios globais de aceite

- Nenhum cliente autenticado consegue alterar diretamente configuração, auditoria,
  jornada, sessão, telemetria, uso de IA ou respostas TAM pela Data API.
- Toda Action e todo Route Handler remanescente valida payload, usuário, papel,
  tenant e propriedade dos identificadores recebidos.
- `record_ai_usage` deixa de ser um `SECURITY DEFINER` exposto a `authenticated`; a
  persistência de uma simulação é atômica e verifica que a sessão pertence ao usuário
  e ao tenant autenticados pela aplicação.
- A IA pode redigir a fala e o feedback do lead, mas não decide paciência, técnica,
  vitória, derrota, conclusão de nível ou progressão da jornada.
- O projeto mantém somente `tests/unit/` e `tests/e2e/`, e toda documentação continua
  sob `docs/`, salvo `AGENTS.md`, `CLAUDE.md` e `README.md`.
- Typecheck, ESLint, 100% das suítes Vitest, build, E2E público, E2E autenticado,
  árvore de peers e `npm audit` passam.
- O Fallow termina sem findings `error`, sem warnings novos, sem função acima de
  ciclomática 20/cognitiva 15, sem CRAP maior ou igual a 30 e sem nova família de
  duplicação. Findings preexistentes só podem permanecer se forem explicitamente
  justificados no próprio documento; a meta deste plano é eliminar os 25 grupos
  atuais, não criar uma baseline que os esconda.

## Regras de execução

1. Antes de instalar ou validar, executar:

   ```bash
   source "$NVM_DIR/nvm.sh"
   nvm use
   node --version
   npm --version
   ```

   Esperado: Node `v24.18.1` e npm `11.16.0`.

2. Não alterar ou apagar trabalho preexistente. Verificar `git status --short` antes
   de cada lote e interromper se surgir uma mudança externa nos mesmos arquivos.
3. Não criar commit nem worktree. Cada tarefa termina com testes e `git diff --check`.
4. Não aplicar SQL hospedado enquanto a Tarefa 14 não tiver aprovação explícita do
   usuário e todos os gates locais anteriores estiverem verdes.
5. Não usar supressões Fallow, ESLint ou TypeScript para acomodar os problemas desta
   auditoria.

---

## Tarefa 1 — fechar o redirecionamento aberto e falhar fechado na identidade

**Arquivos:**

- Criar: `tests/unit/auth-paths.test.ts`
- Criar: `tests/unit/current-user.test.ts`
- Criar: `src/lib/validation/auth.ts`
- Modificar: `src/helpers/auth/paths.ts`
- Modificar: `src/actions/auth.ts`
- Modificar: `src/lib/auth/current-user.ts`
- Modificar: `tests/unit/sdr-page.test.tsx`

### Passo 1 — escrever os testes de regressão

Em `tests/unit/auth-paths.test.ts`, cobrir exatamente estes contratos:

```ts
expect(sanitizeNextPath("/dashboard?tab=geral#topo")).toBe(
  "/dashboard?tab=geral#topo"
);
expect(sanitizeNextPath("//evil.example/path")).toBe("/dashboard");
expect(sanitizeNextPath("/\\evil.example/path")).toBe("/dashboard");
expect(sanitizeNextPath("/auth/callback")).toBe("/dashboard");
expect(sanitizeNextPath("https://evil.example/path")).toBe("/dashboard");
```

Em `tests/unit/current-user.test.ts`, simular usuário Supabase válido sem registro em
`public.users` e exigir `ProfileProvisioningError`, mesmo quando `app_metadata`
contiver `tenant_id` e `role`. Cobrir também perfil persistido válido e falha de leitura.

Em testes da Action de autenticação, exigir rejeição de email inválido, senha vazia,
nome ausente no cadastro e nome maior que 120 caracteres.

### Passo 2 — confirmar o vermelho

```bash
npm test -- tests/unit/auth-paths.test.ts tests/unit/current-user.test.ts
```

Esperado: o caso com barra invertida e o fallback por `app_metadata` falham na
implementação atual.

### Passo 3 — implementar a correção mínima

Definir em `src/lib/validation/auth.ts` schemas Zod reutilizados pelas Actions:

```ts
export const signInSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
  next: z.unknown(),
});

export const signUpSchema = signInSchema.extend({
  fullName: z.string().trim().min(2).max(120),
});
```

Em `sanitizeNextPath`, rejeitar `\\`, criar a URL contra uma origem sentinela e só
retornar `pathname + search + hash` quando a origem continuar igual e o pathname não
começar por `/auth`:

```ts
const base = new URL("https://tcc.invalid");
const candidate = new URL(value, base);

if (value.includes("\\") || candidate.origin !== base.origin) return fallback;
if (!candidate.pathname.startsWith("/") || candidate.pathname.startsWith("/auth")) {
  return fallback;
}

return `${candidate.pathname}${candidate.search}${candidate.hash}`;
```

Em `getAuthenticatedActor`, exigir `profile !== null`; remover tenant e papel de
`app_metadata` como fonte de autorização. Email e nome ainda podem ter fallback de
apresentação, mas `tenant_id` e `role` devem vir exclusivamente de `public.users`.

### Passo 4 — validar

```bash
npm test -- tests/unit/auth-paths.test.ts tests/unit/current-user.test.ts tests/unit/sdr-page.test.tsx
npm run typecheck
npm run lint
git diff --check
```

---

## Tarefa 2 — centralizar constantes e schemas de entrada

**Arquivos:**

- Criar: `src/constants/game.ts`
- Criar: `src/lib/validation/simulation.ts`
- Criar: `tests/unit/simulation-validation.test.ts`
- Modificar: `src/app/api/simulations/message/route.ts`
- Modificar: `src/helpers/game/pedagogy.ts`
- Modificar: `src/components/simulation/simulation-workspace.tsx`
- Modificar: `src/components/simulation/level-zero-workspace.tsx`
- Modificar: `tests/unit/game-routes.test.ts`
- Modificar: `tests/unit/pedagogy.test.ts`
- Modificar: `tests/e2e/authenticated-smoke.spec.ts`

### Passo 1 — escrever os contratos

Adicionar testes para:

- `levelId` aceitar apenas inteiros de 0 a 5;
- mensagem trimada entre 1 e 4.000 caracteres;
- cada campo de CRM ter no máximo 5.000 caracteres;
- `currentPatience` ser número finito entre 0 e 100;
- `journey` enviado pelo cliente nunca substituir a jornada persistida;
- o valor inicial da paciência ser uma única constante compartilhada.

### Passo 2 — confirmar o vermelho

```bash
npm test -- tests/unit/simulation-validation.test.ts tests/unit/game-routes.test.ts
```

Esperado: `levelId: 1.5` e mensagem com 4.001 caracteres são aceitos hoje pelo Route
Handler de mensagens.

### Passo 3 — criar as fontes únicas

Em `src/constants/game.ts`:

```ts
export const INITIAL_LEAD_PATIENCE = 70;
export const MAX_SIMULATION_MESSAGE_LENGTH = 4_000;
export const MAX_CRM_FIELD_LENGTH = 5_000;
```

Em `src/lib/validation/simulation.ts`, exportar `gameLevelIdSchema`,
`gamePhaseSchema`, `crmFieldSchema`, `crmStateSchema`,
`simulationMessagePayloadSchema`, `completeLevelZeroPayloadSchema`,
`setPhasePayloadSchema` e `crmFieldPayloadSchema`. Todos os schemas de nível usam
`.int()` antes de `.min()` e `.max()`; strings usam `.trim()` e limites explícitos.

Remover os schemas duplicados dos Route Handlers. Substituir todos os literais `70`
de produção por `INITIAL_LEAD_PATIENCE`; manter valores literais nos testes apenas
quando o teste verificar deliberadamente o contrato numérico.

### Passo 4 — validar

```bash
npm test -- tests/unit/simulation-validation.test.ts tests/unit/game-routes.test.ts tests/unit/pedagogy.test.ts
npm run typecheck
npm run lint
git diff --check
```

---

## Tarefa 3 — criar a migration de autoridade mínima e atomicidade

**Arquivos:**

- Criar por comando: o arquivo `*_harden_domain_mutations.sql` em
  `supabase/migrations/`, usando o timestamp gerado pela CLI
- Modificar: `tests/unit/supabase-policy-hardening.test.ts`
- Criar: `tests/unit/supabase-atomic-functions.test.ts`
- Modificar: `docs/supabase-auth.md`

### Passo 1 — ampliar os testes SQL antes da migration

Fazer os testes lerem todas as migrations em ordem e exigirem o estado final:

- `authenticated` não possui `INSERT`, `UPDATE` nem `DELETE` sobre
  `tenant_config`, `tenant_config_audit`, `user_journey`, `simulation_sessions`,
  `telemetry_xapi`, `ai_usage` e `tam_responses`;
- as policies de mutação direta nessas tabelas são removidas;
- os `SELECT` atuais e as policies de leitura por tenant permanecem;
- nove tabelas continuam com `ENABLE` e `FORCE ROW LEVEL SECURITY`;
- nenhuma função pública de escrita é `SECURITY DEFINER` executável por
  `authenticated`;
- funções de escrita têm `set search_path = ''`, nomes totalmente qualificados e
  `EXECUTE` concedido somente a `service_role`;
- a função de conclusão de simulação rejeita sessão que não corresponda a
  `tenant_id` e `user_id` recebidos;
- configuração+auditoria, Nível 0 e resultado de simulação são uma transação cada.

### Passo 2 — confirmar o vermelho

```bash
npm test -- tests/unit/supabase-policy-hardening.test.ts tests/unit/supabase-atomic-functions.test.ts
```

Esperado: falha porque a baseline concede mutações diretas e
`record_ai_usage` continua exposta a `authenticated`.

### Passo 3 — gerar e escrever a migration

Gerar o nome sem inventar timestamp:

```bash
npx --yes supabase@2.113.0 migration new harden_domain_mutations
```

A migration deve:

1. Revogar mutações diretas das sete tabelas de domínio/evidência listadas acima.
2. Remover as policies de `INSERT`/`UPDATE` correspondentes, preservando leitura RLS.
3. Substituir `record_ai_usage` pelo fluxo atômico de conclusão; se a função precisar
   existir durante a transição, recriá-la como `SECURITY INVOKER`, validar a sessão
   em `public.simulation_sessions` e conceder execução somente a `service_role`.
4. Criar os seguintes RPCs públicos, todos `SECURITY INVOKER`, com
   `set search_path = ''` e `GRANT EXECUTE TO service_role`:

   - `public.save_tenant_config_with_audit(p_tenant_id uuid, p_user_id uuid, p_config jsonb)`:
     captura a configuração anterior, faz o upsert, grava a auditoria e retorna a
     configuração e o `audit_id`.
   - `public.complete_level_zero(p_tenant_id uuid, p_user_id uuid, p_session_id uuid,
     p_next_journey jsonb, p_telemetry jsonb)`:
     cria/conclui a sessão, atualiza a jornada e insere todos os statements xAPI.
   - `public.commit_simulation_outcome(p_tenant_id uuid, p_user_id uuid,
     p_session_id uuid, p_journey jsonb, p_session jsonb, p_usage jsonb,
     p_telemetry jsonb)`:
     trava a sessão `FOR UPDATE`, verifica propriedade, impede segundo uso de IA na
     mesma tentativa, atualiza jornada/sessão e insere uso+telemetria.
   - `public.record_crm_field_event(p_tenant_id uuid, p_user_id uuid,
     p_session_id uuid, p_session jsonb, p_telemetry jsonb)`:
     verifica propriedade e persiste sessão+evidência CRM na mesma transação.

5. Impor no banco as invariantes que não dependem do cliente: paciência entre 0 e
   100, nível entre 0 e 5, usuário/sessão do mesmo tenant e `user_id` não nulo nas
   evidências geradas por usuário.

Não colocar a service-role em policy; ela já ignora RLS. A proteção é a combinação de
segredo server-only, autenticação/autorização anterior à chamada e validações das
funções.

### Passo 4 — validar a migration sem mutação hospedada

```bash
npm test -- tests/unit/supabase-policy-hardening.test.ts tests/unit/supabase-atomic-functions.test.ts
rg -n "grant (insert|update|delete).*authenticated|security definer" supabase/migrations
git diff --check
```

O segundo comando pode encontrar definições históricas nas migrations anteriores; os
testes devem avaliar o estado SQL final, e a migration nova deve conter as revogações.

---

## Tarefa 4 — criar o adaptador Supabase administrativo e dividir o store

**Arquivos:**

- Criar: `src/lib/supabase/admin-client.ts`
- Criar: `src/lib/supabase/read-store.ts`
- Criar: `src/lib/supabase/mutation-store.ts`
- Criar: `src/lib/supabase/analytics-store.ts`
- Criar: `tests/unit/supabase-admin-client.test.ts`
- Modificar e depois remover: `src/lib/supabase/store.ts`
- Modificar: `src/lib/telemetry/store.ts`
- Modificar: `src/lib/ops/readiness.ts`
- Modificar: todos os imports de `@/lib/supabase/store`
- Modificar: `package.json`
- Modificar: `package-lock.json`

### Passo 1 — instalar a fronteira server-only e escrever os testes

```bash
npm install --save-exact server-only@0.0.1
```

Testar que o cliente administrativo:

- falha com mensagem explícita sem URL ou service-role fora de demo local;
- usa `persistSession: false`, `autoRefreshToken: false` e
  `detectSessionInUrl: false`;
- não é importado por nenhum arquivo com `"use client"`;
- não exporta chave nem lê variável `NEXT_PUBLIC_*` como credencial administrativa.

### Passo 2 — implementar o adaptador

O início de `admin-client.ts` deve ser:

```ts
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error("Supabase administrativo não configurado no servidor.");
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
```

Manter o cliente autenticado de `clients.ts` apenas para autenticação e leituras RLS.

### Passo 3 — separar responsabilidades

- `read-store.ts`: `getTenantConfig`, `getTenantConfigAuditForActor`,
  `getOrCreateUserJourney` na parte de leitura; a criação usa o admin client somente
  depois de autenticar o actor e deve lidar com corrida pelo unique key.
- `mutation-store.ts`: wrappers tipados para os quatro RPCs da Tarefa 3 e a inserção
  TAM server-only.
- `analytics-store.ts`: leituras de analytics e evidência acadêmica, compartilhando
  um único carregador de linhas por tenant.
- `telemetry/store.ts`: deixar de escrever com o cliente autenticado; delegar ao
  commit atômico ou ao admin client conforme o caso.

Remover `store.ts` somente depois de `rg -n '@/lib/supabase/store' src tests` retornar
zero.

### Passo 4 — validar

```bash
npm test -- tests/unit/supabase-admin-client.test.ts tests/unit/tenant-config-store.test.ts tests/unit/telemetry.test.ts
npm run typecheck
npm run lint
git diff --check
```

---

## Tarefa 5 — substituir mutações internas por Server Actions

**Arquivos:**

- Criar: `src/actions/tenant-config.ts`
- Criar: `src/actions/onboarding.ts`
- Criar: `src/actions/game.ts`
- Criar: `src/actions/crm.ts`
- Criar: `src/actions/tam.ts`
- Criar: `tests/unit/tenant-config-actions.test.ts`
- Criar: `tests/unit/onboarding-actions.test.ts`
- Criar: `tests/unit/game-actions.test.ts`
- Criar: `tests/unit/crm-actions.test.ts`
- Criar: `tests/unit/tam-actions.test.ts`
- Modificar: `src/components/admin/tenant-config-form.tsx`
- Modificar: `src/components/simulation/level-zero-workspace.tsx`
- Modificar: `src/components/simulation/simulation-workspace.tsx`
- Modificar: `src/components/tam/tam-form.tsx`
- Excluir após migração: `src/app/api/admin/tenant-config/route.ts`
- Excluir após migração: `src/app/api/onboarding/extract/route.ts`
- Excluir após migração: `src/app/api/game/state/route.ts`
- Excluir após migração: `src/app/api/simulations/crm-field/route.ts`
- Excluir após migração: `src/app/api/tam/route.ts`
- Excluir: `src/app/api/telemetry/route.ts`

### Passo 1 — portar os testes de contrato antes do código

Cada arquivo de Action deve testar:

- schema inválido retorna estado de erro estável e não chama Supabase/IA;
- sessão ausente falha;
- papel incorreto falha;
- tenant e usuário vêm de `requireActionActor`, nunca do payload;
- sucesso chama exatamente um wrapper server-only;
- falha de persistência não retorna sucesso;
- `completeLevelZeroAction` é idempotente;
- `setPhaseAction` respeita nível atual, existência de boss e desbloqueio;
- `recordCrmFieldAction` só aceita níveis 4/5 e sessão do actor;
- `submitTamAction` valida as três escalas e comentário;
- `extractTenantConfigAction` aceita descrição entre 20 e 8.000 caracteres.

### Passo 2 — confirmar o vermelho

```bash
npm test -- tests/unit/tenant-config-actions.test.ts tests/unit/onboarding-actions.test.ts tests/unit/game-actions.test.ts tests/unit/crm-actions.test.ts tests/unit/tam-actions.test.ts
```

### Passo 3 — implementar Actions pequenas

Todo arquivo começa com `"use server"`. O padrão obrigatório é:

```ts
export async function submitTamAction(input: unknown) {
  const parsed = tamPayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  const actor = await requireActionActor("sdr");
  const result = await persistTamResponse(actor, parsed.data);
  revalidatePath("/validacao-tam");
  return { ok: true as const, result };
}
```

Criar em `src/lib/auth/action-guard.ts` apenas se necessário para mapear erros de
autenticação/autorização em um contrato compartilhado; não colocar regras de negócio
nesse guard.

Atualizar componentes para chamar Actions dentro de `startTransition` ou por
`useActionState`. Manter `/api/simulations/message` porque SSE exige um contrato HTTP
streaming. Remover o endpoint genérico `/api/telemetry`, que não possui consumidor de
produção e permitiria evidência arbitrária.

### Passo 4 — validar e provar que não restaram chamadas internas

```bash
npm test -- tests/unit/tenant-config-actions.test.ts tests/unit/onboarding-actions.test.ts tests/unit/game-actions.test.ts tests/unit/crm-actions.test.ts tests/unit/tam-actions.test.ts
rg -n 'fetch\("/api/(admin/tenant-config|onboarding/extract|game/state|simulations/crm-field|tam|telemetry)' src
npm run typecheck
npm run lint
git diff --check
```

Esperado para o `rg`: nenhuma ocorrência.

---

## Tarefa 6 — tornar a avaliação e a progressão determinísticas

**Arquivos:**

- Modificar: `src/lib/ai/simulator.ts`
- Modificar: `src/helpers/game/pedagogy.ts`
- Modificar: `src/types/domain.ts`
- Modificar: `src/helpers/ai/prompts.ts`
- Criar: `tests/unit/simulator-authority.test.ts`
- Modificar: `tests/unit/pedagogy.test.ts`
- Modificar: `tests/unit/prompts.test.ts`

### Passo 1 — escrever os casos adversariais

Mockar o provider para devolver `patienceDelta: 40`, `gameOver: false` e
`levelCompleted: true` quando a avaliação determinística produzir derrota. O resultado
final deve preservar integralmente os campos determinísticos. Fazer o inverso para uma
vitória determinística e uma resposta maliciosa do modelo.

Exigir que apenas estes campos possam vir do modelo:

- `leadReplyText`;
- `feedback` textual;
- metadados técnicos de uso, custo e modelo.

### Passo 2 — confirmar o vermelho

```bash
npm test -- tests/unit/simulator-authority.test.ts
```

Esperado: hoje o spread posterior sobrescreve paciência, técnica, game over e conclusão.

### Passo 3 — reduzir o schema da IA

Trocar `aiSimulationSchema` por:

```ts
const aiSimulationSchema = z.object({
  leadReplyText: z.string().trim().min(1).max(4_000),
  feedback: z.string().trim().min(1).max(2_000),
});
```

Construir o resultado com `...deterministic` por último para os campos de autoridade.
Não pedir ao modelo `patienceDelta`, `techniqueIdentified`, `gameOver` nem
`levelCompleted`. Ajustar os prompts para explicar que a IA só redige linguagem
natural, enquanto a aplicação calcula o estado.

Refatorar `applyOutcomeToJourney` em helpers de uma responsabilidade:
`applyRecoveryOutcome`, `applyPromptInjectionOutcome`, `applyBossLossOutcome`,
`applySimulationWinOutcome` e `applyBossCompletionOutcome`. Usar guard clauses para
manter complexidade cognitiva abaixo de 15.

### Passo 4 — validar

```bash
npm test -- tests/unit/simulator-authority.test.ts tests/unit/pedagogy.test.ts tests/unit/prompts.test.ts
npm run typecheck
npm run lint
git diff --check
```

---

## Tarefa 7 — simplificar o Route Handler SSE e confirmar persistência atômica

**Arquivos:**

- Modificar: `src/app/api/simulations/message/route.ts`
- Criar: `src/lib/simulation/run-turn.ts`
- Criar: `src/lib/simulation/stream-events.ts`
- Criar: `tests/unit/simulation-turn.test.ts`
- Criar: `tests/unit/simulation-message-route.test.ts`
- Modificar: `src/lib/supabase/mutation-store.ts`
- Modificar: `src/lib/telemetry/store.ts`

### Passo 1 — testar o orquestrador fora do transporte

Cobrir autenticação, payload inválido, tentativa repetida, jornada incompatível,
sessão alheia, falha do modelo, falha do commit e sucesso. No sucesso, exigir um único
`commitSimulationOutcome` depois do resultado determinístico; em qualquer falha do
commit, o stream emite `error` e nunca emite `final` de sucesso.

### Passo 2 — confirmar o vermelho

```bash
npm test -- tests/unit/simulation-turn.test.ts tests/unit/simulation-message-route.test.ts
```

### Passo 3 — separar transporte e caso de uso

- O Route Handler fica responsável apenas por ler JSON, validar, autenticar, montar
  `ReadableStream` e mapear exceções HTTP/SSE.
- `run-turn.ts` orquestra jornada, configuração, persona, modelo e commit.
- `stream-events.ts` contém `encodeSseEvent` e a emissão incremental de texto.
- Depois de obter o actor, iniciar leituras independentes em paralelo:

  ```ts
  const [storedJourney, tenantConfig, alreadyProcessed] = await Promise.all([
    getOrCreateUserJourney(actor),
    getTenantConfig(actor),
    hasRecordedAiUsageForSession(actor, input.sessionId),
  ]);
  ```

- Envolver `start(controller)` em `try/catch/finally`; emitir um evento `error`
  sanitizado e fechar o controller exatamente uma vez.
- Persistir jornada, sessão, `ai_usage` e telemetria por um único RPC atômico. Não
  transmitir `final` antes da confirmação do banco.

### Passo 4 — validar

```bash
npm test -- tests/unit/simulation-turn.test.ts tests/unit/simulation-message-route.test.ts tests/unit/sse.test.ts tests/unit/telemetry.test.ts
npm run typecheck
npm run lint
git diff --check
```

---

## Tarefa 8 — adicionar limites de erro/carregamento e reduzir Client Components

**Arquivos:**

- Criar: `src/app/global-error.tsx`
- Criar: `src/app/not-found.tsx`
- Criar: `src/app/(private)/error.tsx`
- Criar: `src/app/(private)/loading.tsx`
- Criar: `tests/unit/app-boundaries.test.tsx`
- Modificar: `src/app/layout.tsx` somente se um requisito global obrigatório faltar
- Modificar: páginas privadas que possam usar Suspense localizado

### Passo 1 — escrever testes de renderização

Exigir que:

- `global-error.tsx` e `error.tsx` sejam Client Components, mostrem mensagem segura e
  ofereçam `reset()`;
- `not-found.tsx` use `next/link` para voltar a uma rota válida;
- `loading.tsx` tenha fallback significativo e não replique o shell inteiro;
- o layout raiz continue contendo apenas HTML, body, metadata, fonte e estilos globais.

### Passo 2 — implementar as convenções Next.js

Não mover regras de autenticação para o layout raiz. O erro privado fica dentro do
grupo `(private)`; o global error deve renderizar suas próprias tags `html` e `body`,
conforme a convenção do App Router.

### Passo 3 — validar

```bash
npm test -- tests/unit/app-boundaries.test.tsx
npm run typecheck
npm run lint
npm run build
git diff --check
```

---

## Tarefa 9 — decompor workspaces e formulários complexos

**Arquivos:**

- Criar: `src/hooks/use-simulation-session.ts`
- Criar: `src/hooks/use-simulation-stream.ts`
- Criar: `src/hooks/use-level-zero-progress.ts`
- Criar: `src/components/simulation/level-zero/onboarding-dialog.tsx`
- Criar: `src/components/simulation/level-zero/disc-cards-step.tsx`
- Criar: `src/components/simulation/level-zero/crm-step.tsx`
- Criar: `src/components/simulation/level-zero/methodology-step.tsx`
- Criar: `src/components/simulation/level-zero/completion-step.tsx`
- Modificar: `src/components/simulation/simulation-workspace.tsx`
- Modificar: `src/components/simulation/simulation-workspace-panels.tsx`
- Modificar: `src/components/simulation/level-zero-workspace.tsx`
- Modificar: `src/components/auth/auth-form.tsx`
- Modificar: `src/components/admin/tenant-config-form.tsx`
- Modificar: `tests/unit/simulation-workspace.test.tsx`
- Modificar: `tests/unit/level-zero-onboarding-ui.test.tsx`
- Criar: `tests/unit/auth-form.test.tsx`

### Passo 1 — proteger comportamento com testes

Cobrir envio, streaming `meta/token/replace/final/error`, troca de fase, reset de sessão,
telemetria CRM, todas as etapas do Nível 0, confetti e formulários de autenticação e
configuração.

### Passo 2 — extrair por responsabilidade

- `SimulationWorkspace` compõe estado e painéis; o hook de sessão administra IDs,
  mensagens, paciência e reset; o hook de stream interpreta eventos SSE por funções
  pequenas, sem um `switch` monolítico.
- Gerar `sessionId` apenas no evento que inicia uma tentativa, por helper lazy/ref;
  não executar `crypto.randomUUID()` como inicialização observável durante SSR.
- `LevelZeroWorkspace` compõe os passos extraídos e o hook de progresso; cada passo
  recebe no máximo quatro props sempre que a coesão permitir.
- `AuthForm` separa campos, estado de Action e feedback; cobrir os ramos para baixar
  CRAP sem introduzir memoização sem evidência.
- `TenantConfigForm` move `extractConfig` e `formatConfigError` para helpers puros em
  `src/helpers/tenant-config/` e os testa diretamente.

### Passo 3 — validar limites Fallow focados

```bash
npm test -- tests/unit/simulation-workspace.test.tsx tests/unit/level-zero-onboarding-ui.test.tsx tests/unit/auth-form.test.tsx
fallow health --format compact --no-cache
npm run typecheck
npm run lint
git diff --check
```

Esperado: desaparecerem os findings de `SimulationWorkspace`,
`recordCrmFieldTelemetry`, `handleSseEvent`, `LevelZeroWorkspace`, `AuthForm`,
`extractConfig` e `formatConfigError`.

---

## Tarefa 10 — eliminar duplicação e complexidade nas camadas não visuais

**Arquivos:**

- Criar: `src/helpers/analytics/source-rows.ts`
- Criar: `src/helpers/auth/redirects.ts`
- Criar: `tests/unit/env-file.test.ts`
- Modificar: `src/helpers/analytics/snapshot.ts`
- Modificar: `src/lib/supabase/analytics-store.ts`
- Modificar: `src/lib/ops/readiness.ts`
- Modificar: `src/proxy.ts`
- Modificar: `src/actions/auth.ts`
- Modificar: `scripts/env-file.mjs`
- Modificar: `scripts/supabase-seed-local-admin.mjs`
- Modificar: `src/app/api/admin/exports/academic/route.ts`

### Passo 1 — testar antes das extrações

- Testar parsing, aspas, atualização, inserção e preservação de comentários em
  `scripts/env-file.mjs`.
- Testar os quatro destinos do proxy: público autenticado, público anônimo, privado
  autenticado e privado anônimo, preservando query string.
- Testar `buildGaps`, analytics, export acadêmico e readiness com fonte vazia,
  parcial e completa.
- Testar paginação de `findUserByEmail` no script de seed.

### Passo 2 — consolidar os oito grupos de produção

Eliminar explicitamente os grupos Fallow de produção:

1. extrair o preflight compartilhado de `signInAction` e `signUpAction`;
2. usar os schemas compartilhados da Tarefa 2 nos fluxos de mensagem e CRM;
3. usar um componente estrutural comum nos três blocos repetidos do Nível 0;
4. consolidar o mapeamento/persistência repetida de sessões em
   `mutation-store.ts`;
5. carregar linhas de analytics/academic uma única vez e compartilhar os três
   mapeamentos repetidos;
6. extrair em `redirects.ts` a construção repetida de redirect do proxy.

Reduzir `buildGaps`, `getAnalyticsForActor`, `getAcademicEvidenceForActor`,
`aiReadiness`, `proxy`, `upsertEnvValues`, `nextLines`, `unquoteEnvValue`,
`findUserByEmail` e o GET de export acadêmico por guard clauses, pequenos mapeadores e
testes reais. Não dividir funções apenas para manipular métrica; cada extração deve ter
nome e responsabilidade de domínio.

### Passo 3 — validar

```bash
npm test -- tests/unit/env-file.test.ts tests/unit/analytics-export.test.ts tests/unit/readiness.test.ts
fallow dupes --format compact --no-cache
fallow health --format compact --no-cache
npm run typecheck
npm run lint
git diff --check
```

---

## Tarefa 11 — remover código morto e reduzir a API pública interna

**Arquivos:**

- Excluir: `src/components/admin/operational-readiness-panel.tsx`
- Excluir: `src/components/ai-elements/conversation.tsx`
- Modificar: `scripts/env-file.mjs`
- Modificar: `src/components/ai-elements/message.tsx`
- Modificar: `src/components/ui/button-group.tsx`
- Modificar: `src/components/ui/button.tsx`
- Modificar: `src/components/ui/confetti.tsx`
- Modificar: `src/components/ui/dialog.tsx`
- Modificar: `src/helpers/analytics/snapshot.ts`
- Modificar: `src/helpers/game/crm.ts`
- Modificar: `src/helpers/game/level-zero.ts`
- Modificar: `src/lib/ai/model.ts`
- Modificar: `src/lib/supabase/clients.ts`
- Modificar: `src/lib/telemetry/xapi.ts`

### Passo 1 — rastrear antes de apagar

Executar `fallow dead-code --trace` para os dois arquivos e para cada export abaixo.
Confirmar também com `rg` que não existe import dinâmico ou referência em documentação.

### Passo 2 — executar a remoção explícita

- Tornar `parseEnvText` privado ao script.
- Manter em `message.tsx` somente `MessageResponse`; remover `Message`,
  `MessageContent`, `MessageActions`, `MessageAction`, `MessageBranch`,
  `MessageBranchContent`, `MessageBranchSelector`, `MessageBranchPrevious`,
  `MessageBranchNext`, `MessageBranchPage`, `MessageToolbar` e o tipo
  `MessageResponseProps` se ele não atravessar módulo.
- Remover `ButtonGroupSeparator` e `buttonGroupVariants`.
- Tornar `buttonVariants` privado.
- Remover `ConfettiButton` e o tipo `ConfettiRef` se não for necessário ao ref usado.
- Remover exports não usados `DialogClose`, `DialogOverlay`, `DialogPortal` e
  `DialogTrigger`, preservando as peças realmente importadas pelo Nível 0.
- Remover `buildAnalyticsSnapshot` se os novos helpers substituírem seu contrato.
- Remover `CRM_BASE_REQUIRED_FIELDS`, `CRM_LEVEL_5_REQUIRED_FIELDS`,
  `getMissingRequiredCrmFields`, `buildCrmFieldTelemetryDescriptors` e o tipo
  `CrmFieldTelemetryDescriptor` se continuarem sem consumidor após as Actions.
- Remover `LEVEL_ZERO_MATCH_OPTIONS`.
- Tornar `defaultGroqModel` privado e remover `getPrimaryAiModel`.
- Tornar `isProductionRuntime` privado e remover `createBrowserSupabaseClient`.
- Tornar `allowedXapiVerbIds`, `xapiSchemaVersion` e `xapiStatementSchema` privados,
  mantendo funções públicas de criação/validação usadas.

### Passo 3 — validar zero dead code

```bash
fallow dead-code --format compact --no-cache --fail-on-issues
npm run typecheck
npm run lint
npm test
git diff --check
```

---

## Tarefa 12 — consolidar suporte de testes e gerar cobertura Istanbul

**Arquivos:**

- Criar: `tests/unit/support/actors.ts`
- Criar: `tests/unit/support/requests.ts`
- Criar: `tests/unit/support/supabase.ts`
- Criar: `tests/unit/support/simulation.ts`
- Criar: `tests/e2e/support/authenticated.ts`
- Dividir e excluir: `tests/unit/game-routes.test.ts`
- Substituir e excluir: `tests/unit/tenant-config-route.test.ts`
- Modificar: `tests/unit/onboarding.test.ts`
- Modificar: `tests/unit/readiness.test.ts`
- Modificar: `tests/e2e/authenticated-smoke.spec.ts`
- Modificar: `vitest.config.mts`
- Modificar: `package.json`
- Modificar: `package-lock.json`

### Passo 1 — instalar o provider exato

```bash
npm install --save-dev --save-exact @vitest/coverage-v8@4.1.10
```

Adicionar o script:

```json
"test:coverage": "vitest run --coverage.enabled --coverage.provider=v8 --coverage.reporter=text --coverage.reporter=json --coverage.reporter=json-summary"
```

Configurar `coverage.include` para `src/**/*.{ts,tsx}` e exclusões somente para
declarações e arquivos gerados. `coverage/` já está ignorado.

### Passo 2 — substituir repetição por builders sem esconder comportamento

- `actors.ts`: factories `buildSdrActor` e `buildAdminActor`.
- `requests.ts`: criação tipada de `Request` JSON para o único Route Handler SSE.
- `supabase.ts`: mock fluente único para `select`, `insert`, `update`, `upsert`, `rpc`
  e respostas de erro.
- `simulation.ts`: factory de jornada, CRM e avaliação.
- `authenticated.ts`: login, navegação e espera de evidência na UI.

Dividir `game-routes.test.ts` nos arquivos de Action/Route já definidos nas Tarefas 5
e 7; não criar uma terceira categoria em `tests/`. Portar todos os cenários antes de
apagar o arquivo antigo. Portar `tenant-config-route.test.ts` para Actions.

Os 17 grupos de duplicação em testes devem desaparecer por factories/helpers ou por
casos parametrizados com `it.each`, mantendo nomes de cenário que expliquem a regra.

### Passo 3 — usar cobertura real para o CRAP

```bash
npm run test:coverage
test -f coverage/coverage-final.json
fallow --coverage coverage/coverage-final.json --score --format compact --no-cache
```

Adicionar testes para qualquer função ainda com CRAP maior ou igual a 30; se
ciclomática/cognitiva também exceder o limite, refatorar a função além de aumentar
cobertura. Os 23 findings originais precisam desaparecer, incluindo scripts, TAM e
export acadêmico.

### Passo 4 — validar organização

```bash
find tests -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort
rg -n 'from ["\x27].*tests/' src
```

Esperado: somente `e2e` e `unit`; nenhum import de testes por produção.

---

## Tarefa 13 — corrigir dependências, documentação de runtime e audit

**Arquivos:**

- Modificar: `package.json`
- Modificar: `package-lock.json`
- Modificar: `AGENTS.md`
- Modificar: `README.md`
- Modificar: `docs/briefing.md`
- Modificar: `docs/supabase-auth.md`
- Modificar: `docs/task-coverage.md`

### Passo 1 — atualizar a matriz exata

Aplicar somente estas atualizações confirmadas como correções compatíveis:

- override `postcss`: `8.5.25` → `8.5.26`, mantendo o override;
- `shadcn`: `4.16.1` → `4.16.2`;
- atualizar no lockfile `mermaid` para `11.16.1`, `dompurify` para `3.4.13` e
  `hono` para `4.13.1` dentro dos ranges das dependências existentes;
- preservar `sharp` `0.35.3` e todos os demais pins sem mudança não justificada;
- manter `server-only@0.0.1` e `@vitest/coverage-v8@4.1.10` adicionados nas tarefas
  anteriores.

Comandos:

```bash
npm install --save-dev --save-exact shadcn@4.16.2
npm update mermaid@11.16.1 dompurify@3.4.13 hono@4.13.1 --package-lock-only
npm install
npm ls --all
npm audit --audit-level=low
```

Se `npm update` tentar criar `mermaid`, `dompurify` ou `hono` como dependência direta,
reverter apenas essas três entradas de `package.json`, manter a resolução segura no
lockfile e executar `npm install --package-lock-only`. Não usar `--force` nem aceitar
mudança major.

### Passo 2 — alinhar documentação à arquitetura real

- Atualizar a referência Next.js do `AGENTS.md` para 16.2.12; não fazer downgrade de
  uma matriz exata que já passa typecheck, lint, testes e build.
- Documentar que service-role é usada exclusivamente em módulos `server-only` após
  autenticação/autorização, nunca em Client Components.
- Documentar Server Actions como fronteira das mutações internas, SSE como única
  exceção HTTP interna e os quatro RPCs atômicos.
- Registrar `test:coverage`, E2E autenticado e o processo de advisor no README e em
  `docs/task-coverage.md`.
- Atualizar o briefing apenas onde a mudança de autoridade/determinismo altera o
  comportamento técnico; não reescrever o escopo acadêmico.

### Passo 3 — validar a matriz

```bash
npm ci
npm ls --all
npm audit --audit-level=low
npm run typecheck
npm run lint
npm test
npm run build
git diff --check
```

Esperado: zero vulnerabilidades no audit e zero peer inválido/ausente relevante.

---

## Tarefa 14 — atualizar E2E autenticado e executar rollout remoto controlado

**Arquivos:**

- Modificar: `tests/e2e/authenticated-smoke.spec.ts`
- Modificar: `playwright.auth.config.ts` somente se o isolamento exigir
- Modificar: `scripts/supabase-seed-local-admin.mjs`
- Modificar: `docs/supabase-auth.md`

### Passo 1 — portar o E2E para comportamento visível

Remover chamadas diretas a `/api/game/state`, `/api/simulations/crm-field` e
`/api/tam`. Executar as mesmas regras pela UI:

- admin salva configuração e vê auditoria;
- SDR conclui Nível 0 e vê Nível 1;
- transição de fase e bloqueio de boss aparecem corretamente;
- CRM obrigatório gera evidência durante níveis 4/5;
- perda, recuperação e conclusão de nível persistem após reload;
- TAM é submetido e recebe confirmação;
- uma sessão já processada não aceita segundo resultado.

O E2E continua em porta 3200 e perfil isolado. Não compartilhar fixtures mutáveis com
outro processo de teste.

### Passo 2 — validar localmente antes de pedir rollout

```bash
npm run test:authenticated
npm run test:e2e
```

Somente depois desses comandos e de todos os gates da Tarefa 15 passarem, apresentar
ao usuário: projeto alvo, nome da migration, resumo dos `REVOKE/GRANT`, funções criadas
e consultas de rollback lógico. Solicitar autorização explícita para aplicar no
projeto `kdczrbrhykrsusohxbbo`.

### Passo 3 — aplicar pelo MCP Supabase após autorização explícita

1. `get_project`: confirmar novamente ID e `ACTIVE_HEALTHY`.
2. `list_migrations`: confirmar que as duas migrations atuais continuam sendo as
   últimas e que não existe drift com o mesmo nome.
3. `list_tables` em `public`: confirmar as nove tabelas.
4. `apply_migration`: aplicar exatamente o SQL do arquivo local novo.
5. Não executar reset, squash, branch delete ou remoção de dados.

### Passo 4 — verificar grants, RLS e funções no remoto

Executar pelo MCP, como SQL somente leitura:

```sql
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee = 'authenticated'
  and table_name in (
    'tenant_config', 'tenant_config_audit', 'user_journey',
    'simulation_sessions', 'telemetry_xapi', 'ai_usage', 'tam_responses'
  )
  and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
order by table_name, privilege_type;
```

Esperado: zero linhas.

```sql
select n.nspname as schema_name, p.proname, p.prosecdef,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'record_ai_usage', 'save_tenant_config_with_audit',
    'complete_level_zero', 'commit_simulation_outcome',
    'record_crm_field_event'
  )
order by p.proname;
```

Esperado: nenhum `prosecdef = true`; `authenticated_execute = false`; execução apenas
pela service-role para as funções que permanecerem.

```sql
select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;
```

Esperado: as nove tabelas com as duas flags verdadeiras.

### Passo 5 — fechar advisors de segurança

- Executar advisors `security` e `performance` pelo MCP.
- O warning do `record_ai_usage` deve desaparecer.
- Habilitar **Leaked Password Protection** no Supabase Auth pelo Dashboard conforme
  [a documentação oficial](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection),
  após confirmação para a mudança de configuração hospedada; executar novamente o
  advisor e exigir que o warning desapareça.
- Manter os índices atuais enquanto o banco continuar sem uso representativo. Depois
  de carga real, comparar `pg_stat_user_indexes` e planos das queries antes de remover
  qualquer índice.

---

## Tarefa 15 — executar o gate final integral

### Passo 1 — validar do zero no runtime obrigatório

```bash
source "$NVM_DIR/nvm.sh"
nvm use
npm ci
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm run build
npm run test:e2e
npm run test:authenticated
npm ls --all
npm audit --audit-level=low
fallow --coverage coverage/coverage-final.json --score --format compact --no-cache --fail-on-issues
git diff --check
git status --short
```

### Passo 2 — inspecionar arquitetura e organização

```bash
rg -n '^"use client"' src
rg -n 'fetch\("/api/' src
rg -n 'SUPABASE_SERVICE_ROLE_KEY|createAdminSupabaseClient' src
rg -n 'from ["\x27].*tests/' src
find tests -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort
find . -maxdepth 1 -type f -name '*.md' -printf '%f\n' | sort
```

Aceite manual:

- cada `"use client"` está na menor fronteira necessária;
- o único fetch HTTP interno de mutação é o streaming de
  `/api/simulations/message`;
- service-role aparece somente em arquivos server-only, readiness, exemplos seguros e
  scripts administrativos;
- produção não importa testes;
- `tests/` contém somente `unit/` e `e2e/`;
- a raiz contém somente `AGENTS.md`, `CLAUDE.md` e `README.md` como Markdown.

### Passo 3 — registrar o resultado sem mascarar achados

Atualizar `docs/task-coverage.md` com data, comandos e resultado dos gates. Não salvar
baseline Fallow para esconder finding existente. Se qualquer comando falhar, manter a
tarefa aberta, registrar o erro concreto e corrigir a causa antes de declarar a
remediação concluída.

## Ordem de entrega recomendada

1. Tarefas 1–2: entradas e identidade.
2. Tarefas 3–5: autoridade, atomicidade e Server Actions.
3. Tarefas 6–7: determinismo e streaming.
4. Tarefas 8–10: fronteiras Next.js e complexidade.
5. Tarefas 11–12: código morto, duplicação e cobertura.
6. Tarefa 13: matriz de dependências e documentação.
7. Tarefa 14: E2E autenticado e rollout hospedado autorizado.
8. Tarefa 15: gate final integral.

Essa ordem evita refatorar testes e componentes em torno de APIs que serão removidas,
mantém o banco hospedado intacto durante a correção local e permite interromper antes
do rollout sem deixar alterações remotas parciais.
