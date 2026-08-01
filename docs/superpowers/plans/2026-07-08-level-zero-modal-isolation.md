# Level Zero Modal Isolation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renderizar o Nível 0 como uma experiência modal isolada, sem `AppShell`, sem arena de simulação e sem `SimulationWorkspace` atrás do overlay.

**Architecture:** O Nível 0 deve sair da árvore de renderização da arena. A rota `/sdr` deve escolher entre duas experiências mutuamente exclusivas: `LevelZeroModalExperience` para `journey.currentLevel === 0` e `AppShell + SimulationWorkspace` para níveis 1 a 5. `SimulationWorkspace` passa a ser responsável apenas pela arena de simulação dos níveis avaliados.

**Tech Stack:** Next.js App Router, React client components, shadcn/Radix Dialog, Supabase-authenticated route state, Vitest, Testing Library, Playwright authenticated smoke.

## Global Constraints

- Nível 0 é apenas modal; não pode renderizar arena, CRM lateral, `AppShell`, título `Arena de treino SDR` ou `SimulationWorkspace`.
- Nível 0 continua sem chamar provedores de IA.
- Ao concluir o Nível 0, o usuário deve avançar para Nível 1 e então ver a arena normal.
- Não remover telemetria `completed-level-zero` nem a persistência existente em `/api/game/state`.
- Preservar o isolamento multi-tenant e a jornada persistida como fonte de verdade.
- Confetti no step final dispara apenas uma vez por montagem do fluxo de Nível 0.

---

## Current Root Cause

Hoje há três responsabilidades misturadas:

- `src/app/sdr/page.tsx` decide renderizar `AppShell` e título da arena.
- `src/components/simulation/simulation-workspace.tsx` ainda conhece o Nível 0 e ainda importa/renderiza `LevelZeroWorkspace`.
- `src/components/simulation/level-zero-workspace.tsx` contém o modal e também uma área de revisão por trás do modal via `isReview`.

Isso deixa o fluxo frágil. Mesmo que um `if` esconda parte da arena, basta a jornada cair em um caso de revisão, admin, estado persistido diferente ou hot reload antigo para a árvore da arena aparecer atrás do overlay. A correção correta é fazer o Nível 0 nascer fora do `SimulationWorkspace`.

---

### Task 1: Atualizar testes para a regra de produto

**Files:**
- Modify: `tests/unit/sdr-page.test.tsx`
- Modify: `tests/unit/simulation-workspace.test.tsx`
- Modify: `tests/unit/level-zero-onboarding-ui.test.tsx`
- Modify: `tests/e2e/authenticated-smoke.spec.ts`

**Interfaces:**
- Consumes: `SdrPage`, `SimulationWorkspace`, `LevelZeroWorkspace`.
- Produces: testes que falham enquanto o Nível 0 ainda depender de `SimulationWorkspace`.

- [ ] **Step 1: Ajustar teste da página `/sdr` para qualquer Nível 0 ser modal-only**

Substituir o teste de revisão atual em `tests/unit/sdr-page.test.tsx` por uma expectativa modal-only também para `completedLevels: [0]` quando `currentLevel` ainda for `0`.

```tsx
it("renders only the level zero modal whenever current level is zero", async () => {
  for (const completedLevels of [[], [0] as const]) {
    document.body.innerHTML = "";

    await renderSdrPage({
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 0,
      phase: "briefing",
      completedLevels: [...completedLevels],
    });

    expect(
      screen.getByRole("dialog", { name: "Boas-vindas ao treino SDR" })
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain("Serious Game SDR");
    expect(document.body.textContent).not.toContain("Arena de treino SDR");
    expect(document.body.textContent).not.toContain("Lead virtual");
    expect(document.body.textContent).not.toContain("CRM simulado");
    expect(document.body.textContent).not.toContain("Nível 0: Fundamentos");
  }
});
```

- [ ] **Step 2: Adicionar teste da página `/sdr` para Nível 1 renderizar a arena**

Adicionar no mesmo arquivo:

```tsx
it("renders the arena shell from level one onward", async () => {
  await renderSdrPage({
    ...createInitialJourney(demoUsers[1].id),
    currentLevel: 1,
    phase: "briefing",
    completedLevels: [0],
  });

  expect(document.body.textContent).toContain("Serious Game SDR");
  expect(document.body.textContent).toContain("Arena de treino SDR");
  expect(document.body.textContent).toContain("Lead virtual");
  expect(document.body.textContent).toContain("Nível 1: Triagem");
});
```

- [ ] **Step 3: Atualizar testes de `SimulationWorkspace` para não testar Nível 0**

Remover os testes que renderizam `SimulationWorkspace` com `currentLevel: 0`. Adicionar teste para garantir que o seletor admin não oferece o Nível 0 dentro da arena:

```tsx
it("does not expose level zero inside the simulation arena selector", () => {
  render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);

  const levelSelect = screen.getByRole("combobox", { name: "Nível" });

  expect(within(levelSelect).queryByRole("option", {
    name: "Nível 0: Fundamentos",
  })).toBeNull();
  expect(within(levelSelect).getByRole("option", {
    name: "Nível 1: Triagem",
  })).toBeTruthy();
});
```

Atualizar import:

```tsx
import { render, screen, within } from "@testing-library/react";
```

- [ ] **Step 4: Atualizar teste do modal**

Em `tests/unit/level-zero-onboarding-ui.test.tsx`, remover o teste `keeps the level zero review workspace visible behind the modal during review`. A nova regra é: o componente de Nível 0 é modal-only.

- [ ] **Step 5: Atualizar smoke autenticado para bloquear regressão visual**

Depois de `await page.goto("/sdr");` em `tests/e2e/authenticated-smoke.spec.ts`, adicionar:

```ts
await expect(page.getByText("Arena de treino SDR")).toHaveCount(0);
await expect(page.getByText("Lead virtual")).toHaveCount(0);
await expect(page.getByText("CRM simulado")).toHaveCount(0);
```

- [ ] **Step 6: Rodar testes e confirmar falha**

Run:

```bash
npm test -- tests/unit/sdr-page.test.tsx tests/unit/simulation-workspace.test.tsx tests/unit/level-zero-onboarding-ui.test.tsx
```

Expected: FAIL enquanto `SimulationWorkspace` ainda renderizar ou conhecer o Nível 0.

---

### Task 2: Criar componente isolado para o Nível 0

**Files:**
- Create: `src/components/simulation/level-zero-modal-experience.tsx`
- Modify: `src/components/simulation/level-zero-workspace.tsx`

**Interfaces:**
- Consumes: `LevelZeroWorkspace` modal-only.
- Produces: `LevelZeroModalExperience({ salesFramework?: string })`.

- [ ] **Step 1: Criar wrapper client para o Nível 0**

Criar `src/components/simulation/level-zero-modal-experience.tsx`:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import type { UserJourney } from "@/lib/types";

export function LevelZeroModalExperience({
  salesFramework,
}: {
  salesFramework?: string;
}) {
  const router = useRouter();

  function handleComplete(_journey: UserJourney) {
    router.refresh();
  }

  return (
    <LevelZeroWorkspace
      onComplete={handleComplete}
      salesFramework={salesFramework}
    />
  );
}
```

- [ ] **Step 2: Transformar `LevelZeroWorkspace` em modal-only**

Em `src/components/simulation/level-zero-workspace.tsx`, remover a prop:

```ts
isReview?: boolean;
```

Remover `isReview = false` dos parâmetros.

Remover este bloco inteiro no fim do componente:

```tsx
{isReview ? (
  <div aria-hidden={onboardingOpen} className="flex flex-1 flex-col gap-5 p-5">
    ...
  </div>
) : null}
```

- [ ] **Step 3: Remover estados e imports usados apenas pela área de fundo**

Remover imports de ícones que só serviam à revisão por trás do modal:

```ts
BookOpen,
GripVertical,
```

Remover imports de dados usados apenas pelo matching da revisão:

```ts
LEVEL_ZERO_MATCH_OPTIONS,
scoreLevelZeroMatches,
```

Remover estados:

```ts
const [selectedOption, setSelectedOption] = useState<string | null>(null);
const [matchAnswers, setMatchAnswers] = useState<Record<string, string>>({});
```

Remover derivados:

```ts
const matchScore = useMemo(() => scoreLevelZeroMatches(matchAnswers), [matchAnswers]);
const allMatchesAnswered = LEVEL_ZERO_MATCHES.every((match) => matchAnswers[match.id]);
const allMatchesCorrect = matchScore === LEVEL_ZERO_MATCHES.length;
const canComplete = allFlashcardsReviewed && allMatchesAnswered && allMatchesCorrect;
```

Remover função:

```ts
function assignMatch(matchId: string, answer: string) {
  setMatchAnswers((current) => ({ ...current, [matchId]: answer }));
  setSelectedOption(null);
}
```

- [ ] **Step 4: Simplificar o efeito do confetti**

Substituir:

```ts
if (
  isReview ||
  onboardingStep !== "completion" ||
  hasCelebratedCompletionRef.current
) {
  return;
}
```

por:

```ts
if (onboardingStep !== "completion" || hasCelebratedCompletionRef.current) {
  return;
}
```

Atualizar dependências:

```ts
}, [onboardingStep]);
```

- [ ] **Step 5: Simplificar conclusão**

Substituir `completeLevelZero(source: "workspace" | "onboarding" = "workspace")` por:

```ts
function completeLevelZero() {
  if (!canCompleteFromOnboarding || isPending) {
    setStatus("Revise os perfis DiSC e os cards da metodologia antes de avançar.");
    return;
  }

  startTransition(async () => {
    const response = await fetch("/api/game/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "complete-level-zero",
        sessionId,
        flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
        matchScore: LEVEL_ZERO_MATCHES.length,
      }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => null);
      setStatus(data?.error ?? "Falha ao registrar conclusão do Nível 0.");
      return;
    }

    const data = (await response.json()) as { journey: UserJourney };
    setStatus("Nível 0 concluído.");
    onComplete(data.journey);
  });
}
```

Atualizar o botão final:

```tsx
onClick={completeLevelZero}
```

- [ ] **Step 6: Rodar teste do modal**

Run:

```bash
npm test -- tests/unit/level-zero-onboarding-ui.test.tsx
```

Expected: PASS.

---

### Task 3: Remover Nível 0 do `SimulationWorkspace`

**Files:**
- Modify: `src/components/simulation/simulation-workspace.tsx`

**Interfaces:**
- Consumes: `UserJourney` com `currentLevel` 1 a 5 para a arena.
- Produces: `SimulationWorkspace` sem import, renderização ou fallback de Nível 0.

- [ ] **Step 1: Remover import do Nível 0**

Remover:

```ts
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
```

- [ ] **Step 2: Remover guard inicial de Nível 0**

Remover:

```tsx
const isLevelZeroReview = journey.completedLevels.includes(0);

if (levelId === 0 && !isLevelZeroReview) {
  return (
    <LevelZeroWorkspace
      onComplete={completeLevelZero}
      salesFramework={salesFramework}
    />
  );
}
```

- [ ] **Step 3: Remover renderização de Nível 0 dentro da seção central**

Substituir:

```tsx
{levelId === 0 ? (
  <LevelZeroWorkspace
    isReview={isLevelZeroReview}
    onComplete={completeLevelZero}
    salesFramework={salesFramework}
  />
) : (
  <>
    ...
  </>
)}
```

por apenas o conteúdo de chat:

```tsx
<>
  <div className="flex-1 space-y-4 overflow-y-auto p-5">
    {messages.map((message) => (
      <div
        className={
          message.role === "user"
            ? "ml-auto max-w-[78%] rounded-md bg-primary p-3 text-sm text-primary-foreground"
            : "max-w-[82%] rounded-md bg-background p-3 text-sm"
        }
        key={message.id}
      >
        {message.role === "assistant" ? (
          <MessageResponse>{message.content}</MessageResponse>
        ) : (
          message.content
        )}
      </div>
    ))}
  </div>
  <div className="border-t p-4">
    ...
  </div>
</>
```

Manter o conteúdo interno atual do chat e input; apenas remover o ternário.

- [ ] **Step 4: Remover Nível 0 do seletor admin**

Substituir:

```tsx
{Object.values(LEVELS).map((item) => (
```

por:

```tsx
{Object.values(LEVELS)
  .filter((item) => item.id > 0)
  .map((item) => (
```

- [ ] **Step 5: Remover código morto de conclusão do Nível 0**

Se `completeLevelZero` não tiver mais referências em `SimulationWorkspace`, remover:

```ts
function completeLevelZero(nextJourney: UserJourney) {
  ...
}
```

Manter `applyJourney`, porque os níveis 1 a 5 continuam usando a jornada retornada pela simulação.

- [ ] **Step 6: Rodar teste da arena**

Run:

```bash
npm test -- tests/unit/simulation-workspace.test.tsx
```

Expected: PASS.

---

### Task 4: Alterar a rota `/sdr` para escolher a experiência correta

**Files:**
- Modify: `src/app/sdr/page.tsx`

**Interfaces:**
- Consumes: `journey.currentLevel`, `tenantConfig.salesFramework`.
- Produces: Nível 0 isolado ou arena completa para níveis 1 a 5.

- [ ] **Step 1: Importar o novo componente**

Adicionar:

```ts
import { LevelZeroModalExperience } from "@/components/simulation/level-zero-modal-experience";
```

- [ ] **Step 2: Renderizar Nível 0 fora do `AppShell`**

Substituir a condição atual por:

```tsx
if (journey.currentLevel === 0) {
  return (
    <LevelZeroModalExperience
      salesFramework={tenantConfig.salesFramework}
    />
  );
}
```

Remover a variável `isFirstLevelZeroRun`, porque qualquer `currentLevel === 0` deve ser modal-only.

- [ ] **Step 3: Manter a arena apenas para níveis 1 a 5**

Manter:

```tsx
return (
  <AppShell>
    <main className="mx-auto w-full max-w-7xl px-4 py-8">
      <div className="mb-8">
        <p className="text-sm text-muted-foreground">{actor.user.fullName}</p>
        <h1 className="text-3xl font-semibold tracking-normal">
          Arena de treino SDR
        </h1>
      </div>
      <SimulationWorkspace
        demoMode={actor.demoMode}
        initialJourney={journey}
        salesFramework={tenantConfig.salesFramework}
        userRole={actor.user.role}
      />
    </main>
  </AppShell>
);
```

- [ ] **Step 4: Rodar teste da página**

Run:

```bash
npm test -- tests/unit/sdr-page.test.tsx
```

Expected: PASS.

---

### Task 5: Verificar fluxo autenticado e visual

**Files:**
- Test only: no production file changes.

**Interfaces:**
- Consumes: local `.env`, `LOCAL_TEST_ADMIN_EMAIL`, `LOCAL_TEST_ADMIN_PASSWORD`, Supabase service role.
- Produces: evidência de que `/sdr` mostra apenas modal no Nível 0 e arena no Nível 1.

- [ ] **Step 1: Rodar suíte unitária focada**

Run:

```bash
npm test -- tests/unit/sdr-page.test.tsx tests/unit/level-zero-onboarding-ui.test.tsx tests/unit/simulation-workspace.test.tsx
```

Expected: all tests pass.

- [ ] **Step 2: Rodar typecheck e lint**

Run:

```bash
npm run typecheck
npm run lint
```

Expected: both commands exit 0 with no warnings introduced by this change.

- [ ] **Step 3: Rodar smoke autenticado focado**

Antes, encerrar qualquer `next dev` manual na porta 3000/3200.

Run:

```bash
npm run test:authenticated -- --grep "completes authenticated level zero"
```

Expected: one Playwright test passes; Nível 0 completes without consuming `ai_usage`.

- [ ] **Step 4: Fazer checagem Playwright manual do estado inicial**

Resetar usuário local para Nível 0, subir `npm run dev` e executar script Playwright que valide:

```ts
const result = {
  hasDialog: text.includes("Boas-vindas ao treino SDR"),
  hasAppShellBrand: text.includes("Serious Game SDR"),
  hasArenaTitle: text.includes("Arena de treino SDR"),
  hasLeadVirtual: text.includes("Lead virtual"),
  hasCrmSimulado: text.includes("CRM simulado"),
  hasLevelZeroHeader: text.includes("Nível 0: Fundamentos"),
};
```

Expected:

```json
{
  "hasDialog": true,
  "hasAppShellBrand": false,
  "hasArenaTitle": false,
  "hasLeadVirtual": false,
  "hasCrmSimulado": false,
  "hasLevelZeroHeader": false
}
```

- [ ] **Step 5: Fazer checagem Playwright após concluir o Nível 0**

Completar o modal e clicar `Seguir para o Nível 1`.

Expected:

```ts
await expect(page.getByRole("heading", { name: "Nível 1: Triagem" })).toBeVisible();
await expect(page.getByText("Arena de treino SDR")).toBeVisible();
await expect(page.getByText("Lead virtual")).toBeVisible();
```

---

## Self-Review

**Spec coverage:** O plano separa Nível 0 da arena, remove dependência de `SimulationWorkspace`, preserva conclusão via API, preserva telemetria e mantém a arena para níveis 1 a 5.

**Placeholder scan:** Não há `TBD`, `TODO`, “similar”, nem passos sem comando ou código quando há alteração de código.

**Type consistency:** `LevelZeroModalExperience` consome `salesFramework?: string` e delega `onComplete` para `router.refresh()`. `SdrPage` passa `tenantConfig.salesFramework`. `SimulationWorkspace` permanece recebendo `initialJourney`, mas só deve ser chamado pela rota para níveis 1 a 5.

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-08-level-zero-modal-isolation.md`. Two execution options:

**1. Subagent-Driven (recommended)** - dispatch a fresh subagent per task, review between tasks, fast iteration.

**2. Inline Execution** - execute tasks in this session using executing-plans, batch execution with checkpoints.
