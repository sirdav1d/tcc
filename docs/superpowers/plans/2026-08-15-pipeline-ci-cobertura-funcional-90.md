# Pipeline de CI e Cobertura Funcional de 90% — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar uma pipeline GitHub Actions com typecheck, cobertura funcional mínima de 90% nas quatro métricas e build, elevando a suíte sem testes de copy ou estilos.

**Architecture:** O Vitest continuará instrumentando `src` por padrão, mas excluirá wrappers e primitives estritamente visuais definidos na especificação. A cobertura será elevada por fronteiras funcionais e somente então o threshold global será ativado; o workflow executará typecheck, coverage e build em jobs independentes.

**Tech Stack:** Node.js 24.18.1, npm 11.16.0, TypeScript 6.0.3, Vitest 4.1.10 com V8, Next.js 16.2.12 e GitHub Actions.

## Global Constraints

- Trabalhar exclusivamente no checkout atual da branch `develop`; não criar nem usar worktrees.
- Preservar versões exatas do `package.json` e o `package-lock.json`.
- Executar `nvm use` antes de instalar dependências ou validar o projeto.
- Manter testes em `tests/unit` ou `tests/e2e`; esta implementação usa apenas `tests/unit`.
- Não criar testes de copy, textos literais, classes CSS, tokens visuais, snapshots puramente visuais ou aparência.
- Testes de componentes devem provar comportamento, acessibilidade, estado ou contrato observável.
- Exigir 90% globais em statements, branches, functions e lines do escopo funcional.
- Não configurar branch protection, rulesets, deploy, lint ou E2E nesta pipeline.
- Preservar a alteração não relacionada já presente em `AGENTS.md` e usar staging explícito em todos os commits.

---

### Task 1: Delimitar a cobertura funcional

**Files:**
- Modify: `vitest.config.mts`

**Interfaces:**
- Consumes: `npm run test:coverage` e `src/**/*.{ts,tsx}`.
- Produces: uma lista explícita de exclusões visuais; mantém temporariamente os thresholds por arquivo já existentes.

- [ ] **Step 1: Registrar a linha de base atual**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm run test:coverage
```

Expected: 54 arquivos e 239 testes passam; a cobertura ampla permanece próxima de 73,91% statements, 65,59% branches, 71,86% functions e 74,8% lines.

- [ ] **Step 2: Configurar exclusões estritamente visuais**

Substituir `coverage.exclude` por:

```ts
exclude: [
  "src/**/*.d.ts",
  "src/**/*.generated.{ts,tsx}",
  "src/app/**/{page,layout,loading,error,global-error,not-found}.tsx",
  "src/components/ai-elements/**",
  "src/components/brand/**",
  "src/components/landing/**",
  "src/components/layout/**",
  "src/components/ui/**",
  "src/providers/**",
  "src/constants/brand.ts",
],
```

Não adicionar thresholds globais ainda; os testes das tarefas seguintes precisam elevar a cobertura antes de tornar o gate obrigatório.

- [ ] **Step 3: Medir o novo escopo**

Run:

```bash
npm run test:coverage
```

Expected: testes passam e a linha de base funcional fica aproximadamente em 79,65% statements, 73,46% branches, 79,7% functions e 80,99% lines.

- [ ] **Step 4: Revisar o escopo contra a proibição de testes visuais**

Run:

```bash
git diff --check
git diff -- vitest.config.mts
```

Expected: somente exclusões justificadas pela especificação aparecem; actions, helpers, hooks, `lib`, proxy, Route Handlers e componentes funcionais continuam instrumentados.

- [ ] **Step 5: Commitar a delimitação**

```bash
git add vitest.config.mts
git commit -m "test: delimitar cobertura funcional"
```

### Task 2: Cobrir proxy, clientes Supabase e autenticação

**Files:**
- Create: `tests/unit/proxy.test.ts`
- Create: `tests/unit/supabase-clients.test.ts`
- Create: `tests/unit/auth-callback-route.test.ts`
- Modify: `tests/unit/auth-actions.test.ts`

**Interfaces:**
- Consumes: `proxy(request)`, `getSupabasePublicConfig()`, `hasSupabasePublicEnv()`, `isLocalSupabaseDemoAllowed()`, `createServerSupabaseClient()`, `signInAction()`, `signUpAction()`, `signOutAction()` e `GET(request)` do callback.
- Produces: cobertura dos fluxos autenticado, demo, configuração ausente, cookies, erros do provider e redirects sanitizados.

- [ ] **Step 1: Escrever testes do proxy que falham nas rotas ainda descobertas**

Criar casos que mockem `next/server`, `@supabase/ssr` e
`@/lib/supabase/clients` com esta matriz completa:

| Caminho | Supabase público | Demo local | Resultado observável |
| --- | --- | --- | --- |
| `/` e `/auth` | ausente | `false` | `NextResponse.next` |
| `/sdr` | ausente | `true` | `NextResponse.next` |
| `/dashboard?tab=team` | ausente | `false` | redirect `/auth?error=configuration&next=%2Fdashboard%3Ftab%3Dteam` |
| `/sdr?level=2` | presente | n/a | usuário ausente redireciona com `next` sanitizado |
| `/sdr` | presente | n/a | usuário autenticado retorna a resposta atualizada |
| `/sdr` | presente | n/a | `setAll` atualiza request cookies, response cookies e headers |

As asserções devem usar `response.status`, `response.headers`, cookies e URL;
não verificar copy. O teste parametrizado deve chamar `proxy(buildRequest(path))`
e comparar o tipo de resposta e o destino exato definidos na tabela.

- [ ] **Step 2: Executar os testes do proxy e confirmar a falha inicial**

Run:

```bash
npx vitest run tests/unit/proxy.test.ts
```

Expected: FAIL até os mocks representarem corretamente `NextRequest`, `NextResponse` e `createServerClient`.

- [ ] **Step 3: Completar os mocks mínimos do proxy**

Usar uma factory com pathname, search, clone de URL e cookie store mutável:

```ts
function buildRequest(path: string) {
  const url = new URL(path, "https://app.example.com");
  const cookieValues = new Map<string, string>();
  return {
    nextUrl: {
      pathname: url.pathname,
      search: url.search,
      clone: () => new URL(url),
    },
    cookies: {
      getAll: vi.fn(() => []),
      set: vi.fn((name: string, value: string) => cookieValues.set(name, value)),
    },
  };
}
```

- [ ] **Step 4: Cobrir configuração pública e adaptação de cookies do Supabase**

Adicionar em `supabase-clients.test.ts` a seguinte matriz:

| Cenário | Entrada | Evidência obrigatória |
| --- | --- | --- |
| publishable preferida | URL, publishable e anon presentes | retorno usa publishable |
| fallback anon | URL e anon presentes | retorno usa anon |
| configuração incompleta | URL ou chave ausente | `getSupabasePublicConfig` lança e `hasSupabasePublicEnv` retorna `false` |
| produção Node | `NODE_ENV=production` | demo desabilitado |
| produção Vercel | `VERCEL_ENV=production` | demo desabilitado |
| teste local | `NODE_ENV=test` sem Vercel | demo habilitado |
| cookie adapter | store aceita escrita | `createServerClient` recebe `getAll` e `setAll` funcionais |
| Server Component | store lança ao escrever | `setAll` não propaga a exceção |

Restaurar todas as variáveis de ambiente em `afterEach` e capturar o terceiro
argumento de `createServerClient` para chamar diretamente os adapters de cookie.

- [ ] **Step 5: Expandir actions de autenticação por efeitos observáveis**

Adicionar em `auth-actions.test.ts` casos para sign-in válido, erro do provider,
sign-up válido com callback, erro de cadastro, sign-out com e sem Supabase, demo
local e configuração ausente em produção. Verificar chamadas e redirects, sem
comparar mensagens de interface:

```ts
expect(mocks.signInWithPassword).toHaveBeenCalledWith({
  email: "sdr@example.com",
  password: "valid-password",
});
expect(mocks.redirect).toHaveBeenCalledWith("/sdr");
expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({
  options: expect.objectContaining({
    emailRedirectTo: "https://app.example.com/auth/callback",
  }),
}));
expect(mocks.signOut).toHaveBeenCalledTimes(1);
```

- [ ] **Step 6: Cobrir o callback de autenticação**

Criar `auth-callback-route.test.ts` com casos para código presente/ausente,
exchange bem-sucedido, erro do Supabase e `next` malicioso. Verificar somente o
destino do redirect e a chamada `exchangeCodeForSession`.

- [ ] **Step 7: Executar a fronteira de autenticação**

Run:

```bash
npx vitest run tests/unit/proxy.test.ts tests/unit/supabase-clients.test.ts tests/unit/auth-actions.test.ts tests/unit/auth-callback-route.test.ts
npm run typecheck
```

Expected: todos os casos passam e o typecheck termina com exit code zero.

- [ ] **Step 8: Commitar os testes de autenticação**

```bash
git add tests/unit/proxy.test.ts tests/unit/supabase-clients.test.ts tests/unit/auth-actions.test.ts tests/unit/auth-callback-route.test.ts
git commit -m "test: ampliar cobertura de autenticação"
```

### Task 3: Cobrir actions de jogo e Route Handlers administrativos

**Files:**
- Modify: `tests/unit/game-actions.test.ts`
- Modify: `tests/unit/analytics-export.test.ts`
- Modify: `tests/unit/readiness.test.ts`
- Modify: `tests/unit/simulation-message-route.test.ts`
- Create: `tests/unit/admin-analytics-route.test.ts`

**Interfaces:**
- Consumes: `completeLevelZeroAction()`, `setPhaseAction()` e os handlers de analytics, export acadêmico, readiness e simulação.
- Produces: cobertura dos caminhos de validação, autorização, persistência, erro e resposta HTTP.

- [ ] **Step 1: Adicionar a matriz de transições de fase**

Cobrir em `game-actions.test.ts` esta matriz de decisões:

| Operação | Estado | Efeito obrigatório |
| --- | --- | --- |
| concluir Nível 0 | fundamentos incompletos | falha antes de autenticar |
| concluir Nível 0 | jornada já concluída | sucesso idempotente, sem RPC |
| concluir Nível 0 | RPC retorna `mode=failed` | falha segura, sem revalidar |
| concluir Nível 0 | jornada válida | RPC recebe journey e um evento por fundamento; `/sdr` é revalidada |
| mudar fase | nível diferente para SDR | falha sem persistir |
| mudar fase | nível positivo para admin | journey persiste o override |
| mudar fase | boss no Nível 0 | falha porque o nível não possui boss |
| mudar fase | boss bloqueado | falha sem persistir |
| mudar fase | boss desbloqueado | journey persiste `phase=boss` |
| mudar fase | store retorna `mode=failed` | falha segura, sem revalidar |

Asserir journey, quantidade/shape da telemetria, parâmetros da RPC e
revalidação; não comparar as mensagens literais.

- [ ] **Step 2: Executar a matriz de jogo**

Run:

```bash
npx vitest run tests/unit/game-actions.test.ts
```

Expected: PASS com todos os fluxos de level zero, override administrativo e boss cobertos.

- [ ] **Step 3: Cobrir contratos HTTP administrativos**

Adicionar casos de sucesso e de erro autenticado com esta matriz:

| Handler | Cenário | Evidência obrigatória |
| --- | --- | --- |
| analytics | admin autorizado | status 200 e snapshot estrutural retornado pelo store |
| analytics | erro auth conhecido | status produzido por `authRouteErrorResponse` |
| analytics | erro desconhecido | exceção relançada |
| export | `format=json` | content-type JSON e store chamado com filtros validados |
| export | `format=csv` | content-type CSV e attachment presente |
| export | período/formato inválido | status 400 antes de consultar o store |
| readiness | admin autorizado | status 200 e somente IDs/status de checks |
| readiness | erro auth conhecido | resposta segura sem valores de ambiente |

Validar status, content-type, shape estrutural e chamadas aos stores; não
validar copy do payload.

- [ ] **Step 4: Completar branches do SSE de simulação**

Em `simulation-message-route.test.ts`, cobrir payload inválido, auth conhecida,
erro desconhecido, abort antes do turno, resultado persistido e falha do stream.
Validar status, eventos SSE tipados e cancelamento.

- [ ] **Step 5: Executar handlers e typecheck**

Run:

```bash
npx vitest run tests/unit/game-actions.test.ts tests/unit/admin-analytics-route.test.ts tests/unit/analytics-export.test.ts tests/unit/readiness.test.ts tests/unit/simulation-message-route.test.ts
npm run typecheck
```

Expected: todos os testes passam e o typecheck termina com exit code zero.

- [ ] **Step 6: Commitar actions e handlers**

```bash
git add tests/unit/game-actions.test.ts tests/unit/admin-analytics-route.test.ts tests/unit/analytics-export.test.ts tests/unit/readiness.test.ts tests/unit/simulation-message-route.test.ts
git commit -m "test: cobrir actions e handlers funcionais"
```

### Task 4: Cobrir hooks e formulários por comportamento

**Files:**
- Create: `tests/unit/use-level-zero-progress.test.tsx`
- Modify: `tests/unit/use-simulation-session.test.tsx`
- Create: `tests/unit/tenant-config-form.test.tsx`
- Create: `tests/unit/tam-form.test.tsx`
- Modify: `tests/unit/simulation-workspace.test.tsx`

**Interfaces:**
- Consumes: `useLevelZeroProgress()`, `useSimulationSession()`, `TenantConfigForm`, `TamForm` e `SimulationWorkspace`.
- Produces: cobertura de eventos, estado, transitions assíncronas, acessibilidade e efeitos externos.

- [ ] **Step 1: Cobrir a máquina de progresso do Nível 0**

Usar `renderHook` e `act` para executar esta sequência determinística:

1. Revisar cartões metodológicos repetidos e comprovar que o conjunto não
   duplica IDs nem avança antes de todos os IDs esperados.
2. Revisar cada flashcard, comprovar unicidade e avançar ao matching somente
   após o último.
3. Associar um item incorretamente, substituir pela opção correta e comprovar
   que score e pares refletem somente a seleção mais recente.
4. Chamar conclusão com fundamento ausente e comprovar que a action não roda.
5. Chamar conclusão completa, capturar `sessionId`, contagens e score enviados,
   e aplicar a journey retornada pela action.
6. Fazer a action retornar `{ ok: false }` e comprovar que não existe journey
   concluída nem avanço indevido.

Asserir índices, conjuntos, pares, score, action payload e journey result.

- [ ] **Step 2: Fechar callbacks da sessão de simulação**

Em `use-simulation-session.test.tsx`, exercitar reset, mudança de nível admin,
seleção de fase, atualização de CRM, envio vazio, erro do stream e conclusão.
Asserir state e chamadas às actions, sem texto literal.

- [ ] **Step 3: Testar configuração do tenant por ações do usuário**

Mockar `TenantConfigEditor`, onboarding action, save action e router. Executar
quatro contratos:

1. Brief com 19 caracteres mantém o botão de extração desabilitado; 20
   caracteres habilitam o controle.
2. Extração `{ ok: true, config, persistence }` mescla somente os campos
   retornados e chama `router.refresh()` uma vez.
3. Extração `{ ok: false, error }` preserva a config inicial e não atualiza a
   rota.
4. `onSave` envia a config editada; sucesso atualiza a rota e falha não a
   atualiza.

Usar role e disabled state para localizar controles; não asserir labels ou
status textuais.

- [ ] **Step 4: Testar TAM por submissão e estado**

Preencher radios por `name`, enviar o formulário e comprovar o payload enviado a
`submitTamAction`; cobrir sucesso, falha e botão disabled durante transition.
Não comparar perguntas ou mensagens literais.

- [ ] **Step 5: Fechar branches funcionais do workspace**

Em `simulation-workspace.test.tsx`, cobrir bloqueio de envio vazio, interrupção,
retry, visibilidade funcional do CRM por nível, reset de tentativa e aplicação
do resultado SSE. Asserir controles, estado e callbacks, nunca classes CSS.

- [ ] **Step 6: Executar hooks e componentes**

Run:

```bash
npx vitest run tests/unit/use-level-zero-progress.test.tsx tests/unit/use-simulation-session.test.tsx tests/unit/tenant-config-form.test.tsx tests/unit/tam-form.test.tsx tests/unit/simulation-workspace.test.tsx
npm run typecheck
```

Expected: todos os testes passam sem snapshots ou asserções de estilo/copy.

- [ ] **Step 7: Commitar os contratos de interface**

```bash
git add tests/unit/use-level-zero-progress.test.tsx tests/unit/use-simulation-session.test.tsx tests/unit/tenant-config-form.test.tsx tests/unit/tam-form.test.tsx tests/unit/simulation-workspace.test.tsx
git commit -m "test: ampliar contratos funcionais da interface"
```

### Task 5: Fechar branches residuais do domínio e das integrações

**Files:**
- Modify: `tests/unit/pedagogy.test.ts`
- Modify: `tests/unit/crm-actions.test.ts`
- Modify: `tests/unit/analytics-filters.test.ts`
- Modify: `tests/unit/analytics-source-rows.test.ts`
- Modify: `tests/unit/analytics-export.test.ts`
- Modify: `tests/unit/tenant-config-format.test.ts`
- Modify: `tests/unit/ai-costs.test.ts`
- Modify: `tests/unit/prompts.test.ts`
- Modify: `tests/unit/current-user.test.ts`
- Modify: `tests/unit/readiness.test.ts`
- Modify: `tests/unit/simulation-turn.test.ts`
- Modify: `tests/unit/simulation-stream-events.test.ts`
- Modify: `tests/unit/supabase-read-store.test.ts`
- Modify: `tests/unit/supabase-mutation-store.test.ts`

**Interfaces:**
- Consumes: helpers e adapters já exportados e os relatórios `text`/`json-summary` do Vitest.
- Produces: pelo menos 90% nas quatro métricas antes da ativação do gate.

- [ ] **Step 1: Cobrir decisões pedagógicas e CRM restantes**

Adicionar matrizes para limites de paciência, derrota de boss, duas vitórias
consecutivas, conclusão final, campos CRM obrigatórios/ausentes, idempotência e
falha de persistência. Asserir deltas, próxima fase, streak, unlocks e payloads.

- [ ] **Step 2: Cobrir filtros e export acadêmico**

Adicionar casos para período ausente/parcial/invertido, timezone, linhas vazias,
campos opcionais, escape CSV e formatos inválidos. Asserir estruturas e valores
serializados do contrato acadêmico, não textos de interface.

- [ ] **Step 3: Cobrir configuração, prompts e seleção de IA**

Adicionar casos para listas vazias/normalizadas, ticket inválido, seed opcional,
provider principal ausente, fallback gratuito, ambos ausentes e erros de modelo
estruturado. Verificar configuração e provider selecionado.

- [ ] **Step 4: Cobrir auth e readiness residuais**

Exercitar perfil ausente, papel inválido, usuário ausente, tenant ausente,
Supabase público incompleto, service role ausente, provider/modelo incompatível
e ambiente pronto. Asserir classes de erro, status e nomes de variáveis, nunca
segredos.

- [ ] **Step 5: Cobrir turno, stream e stores residuais**

Adicionar casos para abort, prompt injection, delta mínimo/máximo, saída parcial
inválida, fallback determinístico, registros inexistentes, erros RPC/PostgREST,
modo demo e modo persistido. Asserir discriminated unions, eventos e parâmetros
de query/RPC.

- [ ] **Step 6: Medir a cobertura e iterar somente nos arquivos funcionais listados**

Run:

```bash
npm run test:coverage
node -e 'const s=require("./coverage/coverage-summary.json").total; console.log(JSON.stringify(s,null,2))'
```

Expected: statements, branches, functions e lines apresentam `pct` maior ou igual a 90.

- [ ] **Step 7: Executar a suíte e typecheck**

Run:

```bash
npm test
npm run typecheck
```

Expected: todos os testes passam e o typecheck termina com exit code zero.

- [ ] **Step 8: Commitar o fechamento de cobertura**

```bash
git add tests/unit/pedagogy.test.ts tests/unit/crm-actions.test.ts tests/unit/analytics-filters.test.ts tests/unit/analytics-source-rows.test.ts tests/unit/analytics-export.test.ts tests/unit/tenant-config-format.test.ts tests/unit/ai-costs.test.ts tests/unit/prompts.test.ts tests/unit/current-user.test.ts tests/unit/readiness.test.ts tests/unit/simulation-turn.test.ts tests/unit/simulation-stream-events.test.ts tests/unit/supabase-read-store.test.ts tests/unit/supabase-mutation-store.test.ts
git commit -m "test: atingir cobertura funcional de 90%"
```

### Task 6: Ativar o gate e criar o workflow

**Files:**
- Modify: `vitest.config.mts`
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: `.nvmrc`, `package-lock.json`, `npm run typecheck`, `npm run test:coverage` e `npm run build`.
- Produces: thresholds globais obrigatórios e jobs estáveis `Typecheck`, `Coverage` e `Build`.

- [ ] **Step 1: Confirmar que o threshold falharia abaixo de 90**

Adicionar temporariamente um threshold 101 para `lines`, executar coverage e
confirmar exit code diferente de zero; remover o valor temporário antes do
próximo passo.

Run:

```bash
npm run test:coverage
```

Expected: FAIL informando que o threshold de lines não foi atingido.

- [ ] **Step 2: Configurar os quatro thresholds reais**

Substituir os thresholds por arquivo por:

```ts
thresholds: {
  statements: 90,
  branches: 90,
  functions: 90,
  lines: 90,
},
```

- [ ] **Step 3: Criar o workflow**

Criar `.github/workflows/ci.yml` com:

```yaml
name: CI

on:
  push:
    branches:
      - main
      - develop
  pull_request:
    branches:
      - main
      - develop

permissions:
  contents: read

concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  typecheck:
    name: Typecheck
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - name: Checkout repository
        uses: actions/checkout@v6
      - name: Set up Node.js
        uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
          cache-dependency-path: package-lock.json
      - name: Install dependencies
        run: npm ci
      - name: Validate types
        run: npm run typecheck

  coverage:
    name: Coverage
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - name: Checkout repository
        uses: actions/checkout@v6
      - name: Set up Node.js
        uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
          cache-dependency-path: package-lock.json
      - name: Install dependencies
        run: npm ci
      - name: Validate tests and coverage
        run: npm run test:coverage

  build:
    name: Build
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      NEXT_TELEMETRY_DISABLED: "1"
    steps:
      - name: Checkout repository
        uses: actions/checkout@v6
      - name: Set up Node.js
        uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
          cache-dependency-path: package-lock.json
      - name: Install dependencies
        run: npm ci
      - name: Build application
        run: npm run build
```

- [ ] **Step 4: Validar cobertura com o gate real**

Run:

```bash
npm run test:coverage
```

Expected: PASS com as quatro métricas globais maiores ou iguais a 90.

- [ ] **Step 5: Validar workflow e whitespace**

Run:

```bash
git diff --check
git diff -- .github/workflows/ci.yml vitest.config.mts
```

Expected: workflow contém apenas os três jobs aprovados, permissões de leitura e triggers de `main`/`develop`.

- [ ] **Step 6: Commitar o gate e a pipeline**

```bash
git add vitest.config.mts .github/workflows/ci.yml
git commit -m "ci: validar tipos cobertura e build"
```

### Task 7: Verificação final integrada

**Files:**
- Verify only: `.github/workflows/ci.yml`
- Verify only: `vitest.config.mts`
- Verify only: `tests/unit/**/*.test.{ts,tsx}`

**Interfaces:**
- Consumes: todos os entregáveis das Tasks 1–6.
- Produces: evidência local completa e working tree contendo apenas a alteração anterior de `AGENTS.md`.

- [ ] **Step 1: Executar o runtime correto**

```bash
source /home/david/.nvm/nvm.sh
nvm use
node --version
npm --version
```

Expected: Node `v24.18.1` e npm `11.16.0`.

- [ ] **Step 2: Executar typecheck**

```bash
npm run typecheck
```

Expected: exit code zero.

- [ ] **Step 3: Executar cobertura**

```bash
npm run test:coverage
```

Expected: todos os testes passam e statements, branches, functions e lines são pelo menos 90%.

- [ ] **Step 4: Executar build**

```bash
npm run build
```

Expected: build Next.js termina com exit code zero no modo demo.

- [ ] **Step 5: Auditar a proibição de testes de copy e estilos**

```bash
git diff main...HEAD -- tests/unit
rg -n "toHaveClass|toHaveStyle|toMatchSnapshot|toMatchInlineSnapshot" tests/unit || true
```

Expected: nenhum teste novo usa matchers de classe, estilo ou snapshot; asserções de componentes demonstram comportamento ou acessibilidade.

- [ ] **Step 6: Confirmar branch, commits e alterações preservadas**

```bash
git branch --show-current
git status --short --branch
git log --oneline --decorate -8
```

Expected: branch `develop`; commits das Tasks 1–6 presentes; `AGENTS.md` continua como alteração local separada caso ainda não tenha sido commitado pelo usuário.
