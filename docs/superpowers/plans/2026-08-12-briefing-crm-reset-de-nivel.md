# Briefing contextual, CRM por nível e reset de tentativa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** exibir um briefing pedagógico específico por nível, mostrar o CRM somente nos níveis 4 e 5 e iniciar uma tentativa completamente nova sempre que o administrador troca de nível.

**Architecture:** `LEVELS` continua sendo a fonte de verdade para conteúdo pedagógico e exigência de CRM. Um componente puro renderiza o briefing sem participar do histórico enviado à IA. `SimulationWorkspace` coordena persistência e layout, enquanto `useSimulationSession` executa um único reset atômico somente depois do sucesso da troca autenticada; a troca de fase mantém a tentativa atual.

**Tech Stack:** Node.js 24.18.1, npm 11.16.0, Next.js 16.2.12, React 19.2.8, TypeScript 6.0.3, Tailwind CSS 4.3.3, Vitest 4.1.10, Testing Library 16.3.2 e Playwright 1.62.1.

## Global Constraints

- A especificação aprovada é `docs/superpowers/specs/2026-08-12-briefing-crm-reset-de-nivel-design.md`.
- O Nível 0 continua isolado; ele recebe `briefing: null` apenas para manter o contrato tipado de `LevelDefinition`.
- Não alterar prompts da IA, pontuação, progressão, boss fights, schemas do Supabase, migrations, payloads SSE ou telemetria persistida.
- Não inserir o exemplo do briefing em `messages`; ele deve ser apenas apresentação e nunca compor a requisição de `/api/simulations/message`.
- A mudança autenticada de nível só pode ser aplicada depois de `setPhaseAction` retornar `ok: true`; em falha, preservar nível, fase, mensagens, input, paciência, CRM, deduplicação e ID de sessão, alterando apenas o feedback de erro.
- Mudanças de fase continuam usando `applyJourney`/`setPhase` e não acionam o reset da tentativa.
- `crmRequired` é a única regra para renderização e layout do CRM. Não duplicar a lista `[4, 5]` em componente algum.
- Usar Server e Client Components nas fronteiras atuais; o novo componente de briefing não precisa de `"use client"` próprio.
- Todos os testes novos permanecem em `tests/unit/` ou `tests/e2e/`, conforme `AGENTS.md`.
- Antes de comandos Node, executar:

  ```bash
  source "$NVM_DIR/nvm.sh"
  nvm use
  node --version
  npm --version
  ```

  Resultado obrigatório: Node `v24.18.1` e npm `11.16.0`.

---

## Task 1: Add the typed per-level briefing contract

**Files:**

- Modify: `src/types/domain.ts`
- Modify: `src/helpers/game/levels.ts`
- Create: `tests/unit/levels.test.ts`

### Step 1: Write the failing level-definition tests

- [ ] Criar `tests/unit/levels.test.ts` com o contrato completo dos níveis da arena:

  ```ts
  import { describe, expect, it } from "vitest";
  import { LEVELS } from "@/helpers/game/levels";

  describe("LEVELS briefings", () => {
    it("defines a concrete seller and lead example for every arena level", () => {
      for (const levelId of [1, 2, 3, 4, 5] as const) {
        const briefing = LEVELS[levelId].briefing;

        expect(briefing).not.toBeNull();
        expect(briefing?.scenario.length).toBeGreaterThan(30);
        expect(briefing?.example.seller.length).toBeGreaterThan(20);
        expect(briefing?.example.lead.length).toBeGreaterThan(20);
        expect(briefing?.expectedBehavior.length).toBeGreaterThan(30);
      }
    });

    it("keeps CRM requirements centralized in the level definitions", () => {
      expect([1, 2, 3].map((id) => LEVELS[id as 1 | 2 | 3].crmRequired)).toEqual([
        false,
        false,
        false,
      ]);
      expect([4, 5].map((id) => LEVELS[id as 4 | 5].crmRequired)).toEqual([
        true,
        true,
      ]);
    });
  });
  ```

### Step 2: Confirm RED

- [ ] Executar:

  ```bash
  npm test -- tests/unit/levels.test.ts
  ```

  Esperado: falha de TypeScript/runtime porque `LevelDefinition` e `LEVELS` ainda não possuem `briefing`.

### Step 3: Add the domain type

- [ ] Em `src/types/domain.ts`, declarar o conteúdo pedagógico antes de `LevelDefinition` e tornar o campo explícito em todo nível:

  ```ts
  export type LevelBriefing = {
    scenario: string;
    example: {
      seller: string;
      lead: string;
    };
    expectedBehavior: string;
  };

  export type LevelDefinition = {
    id: GameLevelId;
    title: string;
    focus: string;
    objective: string;
    briefing: LevelBriefing | null;
    warmup: string[];
    evaluatedSkills: SalesTechnique[];
    crmRequired: boolean;
    hasBossFight: boolean;
    boss?: BossFightDefinition;
  };
  ```

### Step 4: Add the approved concrete content

- [ ] Em `src/helpers/game/levels.ts`, usar `briefing: null` no Nível 0 e inserir exatamente estes blocos nos níveis 1 a 5, logo depois de `objective`:

  ```ts
  // Nível 1
  briefing: {
    scenario:
      "Você iniciou contato com Marina, gerente comercial de uma empresa B2B. Antes de avançar, precisa confirmar porte, operação comercial e aderência ao ICP.",
    example: {
      seller:
        "Marina, para entender se vale aprofundarmos: quantas pessoas atuam hoje no time comercial e como vocês treinam novos SDRs?",
      lead:
        "Somos 18 pessoas em vendas e cada gestor acaba treinando o próprio time de um jeito.",
    },
    expectedBehavior:
      "Faça perguntas objetivas de triagem, confirme os critérios do ICP e desqualifique com respeito se encontrar uma red flag.",
  },

  // Nível 2
  briefing: {
    scenario:
      "Marina afirma apenas que o onboarding comercial demora muito. Sua tarefa é sair do sintoma e descobrir causa, consequência e impacto mensurável.",
    example: {
      seller:
        "Quando o onboarding atrasa, o que muda na meta do time e quanto tempo o gestor perde acompanhando cada novo SDR?",
      lead:
        "A rampagem passa de três meses e os gestores deixam de acompanhar oportunidades para corrigir o básico.",
    },
    expectedBehavior:
      "Aprofunde respostas vagas com perguntas de segunda camada e conecte o problema a um impacto operacional, financeiro ou de receita.",
  },

  // Nível 3
  briefing: {
    scenario:
      "Depois de ouvir a proposta, Marina diz que treinamento não é prioridade agora. Você precisa entender a objeção real antes de responder.",
    example: {
      seller:
        "Entendo. Quando você diz que não é prioridade, pesa mais o orçamento, o momento do time ou a dúvida sobre o resultado?",
      lead:
        "O maior receio é mobilizar os gestores e terminar com mais uma iniciativa que ninguém usa.",
    },
    expectedBehavior:
      "Acolha sem confrontar, isole a causa da objeção e só então responda ao critério que o lead confirmou.",
  },

  // Nível 4
  briefing: {
    scenario:
      "Marina demonstra interesse, mas ainda não está claro quem decide, qual dor tem prioridade e quando a empresa pretende agir. A conversa e o CRM devem evoluir juntos.",
    example: {
      seller:
        "Além de você, quem participa da decisão e qual prazo vocês têm para reduzir o tempo de rampagem?",
      lead:
        "Eu influencio a escolha, mas a aprovação final é do diretor comercial; queremos resolver antes da próxima contratação, em 60 dias.",
    },
    expectedBehavior:
      "Valide autoridade, dor, timing e próximo passo, registrando no CRM somente informações realmente confirmadas pelo lead.",
  },

  // Nível 5
  briefing: {
    scenario:
      "Os critérios principais já foram discutidos. Agora você precisa confirmar valor, remover ambiguidades e combinar uma passagem de bastão útil para o closer.",
    example: {
      seller:
        "Se alinharmos com o diretor como reduzir a rampagem antes da próxima contratação, faz sentido agendarmos uma conversa com o closer na quinta-feira?",
      lead:
        "Sim. Inclua o diretor e envie antes um resumo com impacto esperado, prazo e responsáveis.",
    },
    expectedBehavior:
      "Confirme o valor percebido, decisor, agenda, critério de sucesso e contexto que o closer precisa receber para continuar sem refazer a descoberta.",
  },
  ```

### Step 5: Confirm GREEN and type safety

- [ ] Executar:

  ```bash
  npm test -- tests/unit/levels.test.ts
  npm run typecheck
  ```

  Esperado: teste e TypeScript aprovados.

### Step 6: Commit the contract

- [ ] Executar:

  ```bash
  git add src/types/domain.ts src/helpers/game/levels.ts tests/unit/levels.test.ts
  git commit -m "feat: definir briefings contextuais por nivel"
  ```

---

## Task 2: Render the briefing and condition the CRM layout

**Files:**

- Create: `src/components/simulation/simulation-briefing.tsx`
- Modify: `src/components/simulation/simulation-workspace-panels.tsx`
- Modify: `src/components/simulation/simulation-workspace.tsx`
- Modify: `tests/unit/simulation-workspace.test.tsx`

### Step 1: Write the failing presentation tests

- [ ] Em `tests/unit/simulation-workspace.test.tsx`, criar um helper que aceite nível e fase sem duplicar toda a jornada:

  ```ts
  function journeyAt(
    currentLevel: 1 | 2 | 3 | 4 | 5,
    phase: UserJourney["phase"] = "simulation"
  ): UserJourney {
    return { ...journey, currentLevel, phase };
  }
  ```

- [ ] Adicionar teste parametrizado para ausência/presença do CRM e para a coluna correspondente:

  ```ts
  it.each([1, 2, 3] as const)(
    "does not render or reserve a CRM column at level %s",
    (levelId) => {
      const { container } = render(
        <SimulationWorkspace initialJourney={journeyAt(levelId)} userRole="admin" />
      );

      const workspace = container.firstElementChild as HTMLElement;
      expect(screen.queryByRole("heading", { name: "CRM simulado" })).toBeNull();
      expect(workspace.className).not.toContain("xl:grid-cols-[280px_1fr_340px]");
      expect(workspace.className).toContain(
        "xl:grid-cols-[280px_minmax(0,1fr)]"
      );
    }
  );

  it.each([4, 5] as const)("renders the CRM at level %s", (levelId) => {
    const { container } = render(
      <SimulationWorkspace initialJourney={journeyAt(levelId)} userRole="admin" />
    );

    const workspace = container.firstElementChild as HTMLElement;
    expect(screen.getByRole("heading", { name: "CRM simulado" })).toBeTruthy();
    expect(workspace.className).toContain("xl:grid-cols-[280px_1fr_340px]");
  });
  ```

- [ ] Adicionar os testes do briefing separado da conversa:

  ```ts
  it("shows the level briefing with identified seller and lead examples", () => {
    render(
      <SimulationWorkspace initialJourney={journeyAt(2, "briefing")} userRole="admin" />
    );

    const briefing = screen.getByRole("region", { name: "Briefing do nível" });
    expect(within(briefing).getByRole("heading", { name: "Antes de começar" })).toBeTruthy();
    expect(within(briefing).getByText("Objetivo")).toBeTruthy();
    expect(within(briefing).getByText("Cenário")).toBeTruthy();
    expect(within(briefing).getByText("Vendedor")).toBeTruthy();
    expect(within(briefing).getByText("Lead")).toBeTruthy();
    expect(within(briefing).getByText("Comportamento esperado")).toBeTruthy();
    expect(within(briefing).getByText(/A rampagem passa de três meses/)).toBeTruthy();
  });

  it("does not show the pedagogical briefing outside the briefing phase", () => {
    render(
      <SimulationWorkspace initialJourney={journeyAt(2, "simulation")} userRole="admin" />
    );

    expect(screen.queryByRole("region", { name: "Briefing do nível" })).toBeNull();
  });
  ```

### Step 2: Confirm RED

- [ ] Executar:

  ```bash
  npm test -- tests/unit/simulation-workspace.test.tsx
  ```

  Esperado: falha porque o CRM ainda aparece em todos os níveis, o layout sempre reserva três colunas e o briefing ainda não existe.

### Step 3: Create the pure briefing component

- [ ] Criar `src/components/simulation/simulation-briefing.tsx`:

  ```tsx
  import type { LevelBriefing } from "@/types/domain";

  type SimulationBriefingProps = {
    briefing: LevelBriefing;
    objective: string;
  };

  export function SimulationBriefing({
    briefing,
    objective,
  }: SimulationBriefingProps) {
    return (
      <section
        aria-label="Briefing do nível"
        className="space-y-4 rounded-lg border border-primary/20 bg-primary/5 p-4"
      >
        <h2 className="font-semibold">Antes de começar</h2>
        <BriefingBlock label="Objetivo" text={objective} />
        <BriefingBlock label="Cenário" text={briefing.scenario} />
        <div className="space-y-2">
          <p className="text-sm font-semibold">Exemplo de interação</p>
          <ExampleLine label="Vendedor" text={briefing.example.seller} />
          <ExampleLine label="Lead" text={briefing.example.lead} />
        </div>
        <BriefingBlock
          label="Comportamento esperado"
          text={briefing.expectedBehavior}
        />
      </section>
    );
  }

  function BriefingBlock({ label, text }: { label: string; text: string }) {
    return (
      <div className="space-y-1">
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
    );
  }

  function ExampleLine({ label, text }: { label: string; text: string }) {
    return (
      <div className="rounded-md bg-background p-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-muted-foreground"> — {text}</span>
      </div>
    );
  }
  ```

### Step 4: Wire the briefing into the chat without touching messages

- [ ] Em `simulation-workspace-panels.tsx`, importar `SimulationBriefing`, acrescentar `phase: GamePhase` a `ChatModel` e renderizar o cartão antes de `model.messages.map`:

  ```tsx
  {model.phase === "briefing" && model.level.briefing ? (
    <SimulationBriefing
      briefing={model.level.briefing}
      objective={model.level.objective}
    />
  ) : null}
  {model.messages.map((message) => (
    <ChatMessageBubble key={message.id} message={message} />
  ))}
  ```

- [ ] Em `SimulationWorkspace`, passar `phase: session.phase` para `SimulationChat`. Não modificar `runSimulationRequest` nem `session.messages`.

### Step 5: Condition layout and CRM with `crmRequired`

- [ ] Em `SimulationWorkspace`, substituir o grid fixo por:

  ```tsx
  <div
    className={
      level.crmRequired
        ? "grid gap-5 xl:grid-cols-[280px_1fr_340px]"
        : "grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]"
    }
  >
  ```

- [ ] Renderizar `SimulationCrm` somente quando `level.crmRequired` for verdadeiro:

  ```tsx
  {level.crmRequired ? (
    <SimulationCrm
      model={{
        crm: session.crm,
        level,
        levelId: session.levelId,
        phase: session.phase,
        onFieldBlur: blurCrmField,
        onFieldChange: updateCrmField,
        onRestart: restartSession,
      }}
    />
  ) : null}
  ```

### Step 6: Confirm GREEN

- [ ] Executar:

  ```bash
  npm test -- tests/unit/levels.test.ts tests/unit/simulation-workspace.test.tsx
  npm run typecheck
  ```

  Esperado: CRM ausente nos níveis 1–3, presente nos níveis 4–5, briefing visível somente em `briefing` e nenhuma regressão de tipos.

### Step 7: Commit the presentation behavior

- [ ] Executar:

  ```bash
  git add src/components/simulation/simulation-briefing.tsx src/components/simulation/simulation-workspace-panels.tsx src/components/simulation/simulation-workspace.tsx tests/unit/simulation-workspace.test.tsx
  git commit -m "feat: contextualizar briefing e CRM da arena"
  ```

---

## Task 3: Make attempt reset atomic in the session hook

**Files:**

- Modify: `src/hooks/use-simulation-session.ts`
- Create: `tests/unit/use-simulation-session.test.tsx`

### Step 1: Write the failing hook tests

- [ ] Criar `tests/unit/use-simulation-session.test.tsx` usando `renderHook` e `act`:

  ```tsx
  import { act, renderHook } from "@testing-library/react";
  import { describe, expect, it } from "vitest";
  import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
  import { useSimulationSession } from "@/hooks/use-simulation-session";
  import type { UserJourney } from "@/types/domain";

  const journey: UserJourney = {
    id: "journey-1",
    userId: "user-1",
    currentLevel: 4,
    phase: "simulation",
    bossFightsUnlocked: {
      0: false,
      1: true,
      2: true,
      3: true,
      4: true,
      5: false,
    },
    recoveryWinsNeeded: 0,
    consecutiveSimulationWins: 0,
    completedLevels: [0, 1, 2, 3],
  };

  describe("useSimulationSession attempt lifecycle", () => {
    it("starts a new level with completely fresh attempt state", () => {
      const { result } = renderHook(() => useSimulationSession(journey));
      let previousSessionId = "";

      act(() => {
        result.current.setCrm((current) => ({ ...current, pain: "Rampagem lenta" }));
        result.current.setInput("Mensagem ainda não enviada");
        result.current.appendUserMessage("Mensagem da tentativa anterior");
        result.current.setPatience(19);
        result.current.setLastCrmTelemetry({ "old-session:pain": "Rampagem lenta" });
        previousSessionId = result.current.getOrCreateSessionId();
      });

      const nextJourney = {
        ...journey,
        currentLevel: 5 as const,
        phase: "briefing" as const,
      };

      act(() => {
        result.current.startNewAttempt(
          nextJourney,
          "Nova tentativa iniciada no Nível 5: O Fechamento."
        );
      });

      expect(result.current.levelId).toBe(5);
      expect(result.current.phase).toBe("briefing");
      expect(result.current.messages).toEqual([
        expect.objectContaining({ id: "intro", role: "assistant" }),
      ]);
      expect(result.current.input).toBe("");
      expect(result.current.patience).toBe(INITIAL_LEAD_PATIENCE);
      expect(result.current.crm).toMatchObject({
        company: "Acme B2B",
        contactName: "Marina Alves",
        pain: "",
        authority: "",
        timing: "",
      });
      expect(result.current.lastCrmTelemetry).toEqual({});
      expect(result.current.sessionId).not.toBe(previousSessionId);
      expect(result.current.sessionId).not.toBe("");
      expect(result.current.feedback).toContain("Nova tentativa iniciada");
    });

    it("restarts the current level and phase with the same full reset", () => {
      const { result } = renderHook(() => useSimulationSession(journey));

      act(() => {
        result.current.setCrm((current) => ({ ...current, budget: "R$ 50 mil" }));
        result.current.setInput("rascunho");
        result.current.setPatience(8);
        result.current.restartSession();
      });

      expect(result.current.levelId).toBe(4);
      expect(result.current.phase).toBe("simulation");
      expect(result.current.crm.budget).toBe("");
      expect(result.current.input).toBe("");
      expect(result.current.patience).toBe(INITIAL_LEAD_PATIENCE);
      expect(result.current.messages).toHaveLength(1);
      expect(result.current.sessionId).not.toBe("");
    });
  });
  ```

### Step 2: Confirm RED

- [ ] Executar:

  ```bash
  npm test -- tests/unit/use-simulation-session.test.tsx
  ```

  Esperado: falha porque `startNewAttempt` ainda não existe e `restartSession` não limpa CRM, input nem deduplicação.

### Step 3: Centralize initial values and the atomic reset

- [ ] Em `use-simulation-session.ts`, manter `initialCrm` e `introMessage` como fontes únicas e extrair a operação interna:

  ```ts
  function resetAttempt(nextJourney: UserJourney, nextFeedback: string) {
    const arenaJourney = normalizeArenaJourney(nextJourney);
    const nextSessionId = crypto.randomUUID();

    sessionIdRef.current = nextSessionId;
    setSessionId(nextSessionId);
    setJourney(arenaJourney);
    setLevelId(arenaJourney.currentLevel);
    setPhase(arenaJourney.phase);
    setCrm({ ...initialCrm });
    setLastCrmTelemetry({});
    setFeedback(nextFeedback);
    setInput("");
    setMessages([introMessage]);
    setPatience(INITIAL_LEAD_PATIENCE);
  }

  function startNewAttempt(nextJourney: UserJourney, nextFeedback: string) {
    resetAttempt(nextJourney, nextFeedback);
  }

  function restartSession() {
    resetAttempt(journey, "Sessão reiniciada. Retome o método do nível.");
  }
  ```

- [ ] Expor `startNewAttempt` no objeto retornado pelo hook. Preservar `applyJourney` como atualização não destrutiva para troca de fase e payload final.

### Step 4: Confirm GREEN

- [ ] Executar:

  ```bash
  npm test -- tests/unit/use-simulation-session.test.tsx
  npm run typecheck
  ```

  Esperado: os dois ciclos de reset limpam todo o estado da tentativa e preservam nível/fase apenas no reinício explícito.

### Step 5: Commit the hook lifecycle

- [ ] Executar:

  ```bash
  git add src/hooks/use-simulation-session.ts tests/unit/use-simulation-session.test.tsx
  git commit -m "feat: reiniciar estado completo da tentativa"
  ```

---

## Task 4: Apply the reset only after a successful level change

**Files:**

- Modify: `src/components/simulation/simulation-workspace.tsx`
- Modify: `tests/unit/simulation-workspace.test.tsx`
- Modify: `tests/unit/game-actions.test.ts`

### Step 1: Replace the old admin-selection test with the new contract

- [ ] Em `tests/unit/simulation-workspace.test.tsx`, ajustar o teste de troca autenticada para retornar o novo nível em `briefing` e exigir o payload:

  ```tsx
  it("persists an admin level change as a fresh briefing", async () => {
    const selectedJourney = journeyAt(2, "briefing");
    setPhaseActionMock.mockResolvedValue({ ok: true, journey: selectedJourney });
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);

    fireEvent.change(screen.getByRole("combobox", { name: "Nível" }), {
      target: { value: "2" },
    });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Nível 2: Dor" })).toBeTruthy();
      expect(
        (screen.getByRole("combobox", { name: "Fase" }) as HTMLSelectElement).value
      ).toBe("briefing");
      expect(screen.getByText(/Nova tentativa iniciada/)).toBeTruthy();
    });
    expect(setPhaseActionMock).toHaveBeenCalledWith({
      action: "set-phase",
      levelId: 2,
      phase: "briefing",
    });
  });
  ```

### Step 2: Add success, failure, demo, and phase-preservation tests

- [ ] Adicionar um teste de sucesso partindo do Nível 4 para o 5. Antes da troca, preencher CRM/input e produzir uma resposta SSE com paciência reduzida; após a troca, exigir apenas a introdução, input vazio, paciência `70`, CRM inicial e uma fase `briefing`. Capturar o `sessionId` do primeiro POST e comparar com o `sessionId` enviado pela telemetria após o reset para provar que são diferentes.

- [ ] Adicionar o teste de falha autenticada:

  ```tsx
  it("preserves the current attempt when level persistence fails", async () => {
    setPhaseActionMock.mockResolvedValue({ ok: false, error: "Falha ao salvar fase." });
    render(
      <SimulationWorkspace initialJourney={journeyAt(4)} userRole="admin" />
    );

    fireEvent.change(screen.getByLabelText("Dor"), {
      target: { value: "Rampagem lenta" },
    });
    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), {
      target: { value: "Rascunho preservado" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Nível" }), {
      target: { value: "5" },
    });

    await waitFor(() => {
      expect(screen.getByText("Falha ao salvar fase.")).toBeTruthy();
    });
    expect(screen.getByRole("heading", { name: "Nível 4: O Labirinto" })).toBeTruthy();
    expect((screen.getByLabelText("Dor") as HTMLInputElement).value).toBe(
      "Rampagem lenta"
    );
    expect(
      (
        screen.getByPlaceholderText(
          "Digite a próxima abordagem do SDR"
        ) as HTMLTextAreaElement
      ).value
    ).toBe("Rascunho preservado");
  });
  ```

- [ ] Adicionar teste `demoMode` exigindo troca local direta para `briefing` com o mesmo reset completo e sem chamada de `setPhaseActionMock`.

- [ ] Adicionar teste de troca de fase no mesmo nível: preparar input e CRM, retornar jornada com a fase pedida, trocar o seletor `Fase` e provar que input/CRM permanecem inalterados.

### Step 3: Confirm RED

- [ ] Executar:

  ```bash
  npm test -- tests/unit/simulation-workspace.test.tsx tests/unit/game-actions.test.ts
  ```

  Esperado: falha porque a troca ainda reaproveita a fase atual, o demo só muda `levelId` e o workspace ainda chama `applyJourney` sem reset.

### Step 4: Implement the success-gated level transition

- [ ] Em `SimulationWorkspace`, criar uma função local única para iniciar o novo nível:

  ```ts
  function startLevelAttempt(nextJourney: UserJourney) {
    stream.cancel();
    const nextLevel = LEVELS[nextJourney.currentLevel];
    session.startNewAttempt(
      nextJourney,
      `Nova tentativa iniciada em ${nextLevel.title}. Revise o briefing antes de conversar.`
    );
  }
  ```

- [ ] Substituir `changeLevel` pelo fluxo abaixo. O reset ocorre imediatamente em demo, mas somente após sucesso no modo autenticado:

  ```ts
  function changeLevel(nextLevelId: GameLevelId) {
    if (nextLevelId === 0) return;
    if (!canEditJourney) {
      session.setFeedback("A trilha autenticada usa a jornada persistida como fonte de verdade.");
      return;
    }

    if (demoMode) {
      startLevelAttempt({
        ...session.journey,
        currentLevel: nextLevelId,
        phase: "briefing",
      });
      return;
    }

    startTransition(async () => {
      const result = await setPhaseAction({
        action: "set-phase",
        levelId: nextLevelId,
        phase: "briefing",
      });

      if (!result.ok) {
        session.setFeedback(result.error);
        return;
      }

      startLevelAttempt(result.journey);
    });
  }
  ```

- [ ] Não chamar `startLevelAttempt` em `changePhase` ou em `onFinal`; esses caminhos continuam usando `applyJourney`.

### Step 5: Prove the Server Action accepts and persists the requested briefing

- [ ] Em `tests/unit/game-actions.test.ts`, alterar o caso administrativo para chamar `setPhaseAction` com `phase: "briefing"` e exigir `{ currentLevel: 2, phase: "briefing" }` em `saveUserJourney`. Nenhuma mudança em `src/actions/game.ts` é esperada porque o contrato já suporta essa fase.

### Step 6: Confirm GREEN

- [ ] Executar:

  ```bash
  npm test -- tests/unit/use-simulation-session.test.tsx tests/unit/simulation-workspace.test.tsx tests/unit/game-actions.test.ts
  npm run typecheck
  ```

  Esperado: troca de nível bem-sucedida reseta tudo e abre briefing; falha preserva o contexto; troca de fase preserva a tentativa.

### Step 7: Commit the coordinated transition

- [ ] Executar:

  ```bash
  git add src/components/simulation/simulation-workspace.tsx tests/unit/simulation-workspace.test.tsx tests/unit/game-actions.test.ts
  git commit -m "feat: iniciar nova tentativa ao trocar nivel"
  ```

---

## Task 5: Update the authenticated browser contract

**Files:**

- Modify: `tests/e2e/authenticated-smoke.spec.ts`

### Step 1: Correct the Level 1 expectation

- [ ] No teste `completes authenticated level zero without calling AI`, após seguir para o Nível 1, substituir a expectativa antiga de CRM visível por:

  ```ts
  await expect(page.getByText("CRM simulado")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Briefing do nível" })
  ).toBeVisible();
  ```

### Step 2: Add the authenticated CRM/layout transition

- [ ] Adicionar um teste independente que prepara a jornada no Nível 1 e valida a persistência administrativa:

  ```ts
  test("switches levels into a fresh briefing and shows CRM only when required", async ({
    page,
  }) => {
    await setUserJourneyState({ currentLevel: 1, phase: "simulation" });
    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/sdr");

    await expect(page.getByText("CRM simulado")).toHaveCount(0);
    await page.getByLabel("Nível").selectOption("4");
    await expect(page.getByRole("heading", { name: "Nível 4: O Labirinto" })).toBeVisible();
    await expect(page.getByLabel("Fase")).toHaveValue("briefing");
    await expect(page.getByText("CRM simulado")).toBeVisible();
    await expect(page.getByRole("region", { name: "Briefing do nível" })).toBeVisible();

    await page.getByLabel("Nível").selectOption("2");
    await expect(page.getByRole("heading", { name: "Nível 2: Dor" })).toBeVisible();
    await expect(page.getByLabel("Fase")).toHaveValue("briefing");
    await expect(page.getByText("CRM simulado")).toHaveCount(0);
    await expect(page.getByText(/A rampagem passa de três meses/)).toBeVisible();
  });
  ```

### Step 3: Run the focused authenticated tests

- [ ] Com Supabase local e aplicação disponíveis conforme o setup existente, executar:

  ```bash
  npm run test:authenticated -- --grep "completes authenticated level zero|switches levels into a fresh briefing|records level 4 CRM telemetry"
  ```

  Esperado: os três fluxos passam; Nível 1 e 2 não mostram CRM, Nível 4 mostra CRM, e toda troca administrativa chega em briefing.

### Step 4: Commit the browser contract

- [ ] Executar:

  ```bash
  git add tests/e2e/authenticated-smoke.spec.ts
  git commit -m "test: validar briefing e CRM por nivel"
  ```

---

## Task 6: Final verification and handoff

**Files:**

- Verify only; no production file should be added in this task.

### Step 1: Run all unit tests

- [ ] Executar:

  ```bash
  npm test
  ```

  Esperado: toda a suíte Vitest passa, incluindo os contratos de IA em voz de lead já existentes.

### Step 2: Run static quality gates

- [ ] Executar:

  ```bash
  npm run typecheck
  npm run lint
  ```

  Esperado: zero erros de TypeScript e ESLint.

### Step 3: Build production

- [ ] Executar:

  ```bash
  npm run build
  ```

  Esperado: build Next.js concluído sem erro de renderização, hidratação ou tipos.

### Step 4: Run the full authenticated suite

- [ ] Executar:

  ```bash
  npm run test:authenticated
  ```

  Esperado: todos os fluxos autenticados passam e o estado final do usuário de teste continua recuperável pelos helpers de setup.

### Step 5: Inspect the final diff

- [ ] Executar:

  ```bash
  git status --short
  git diff --check
  git diff HEAD~4 --stat
  git log -5 --oneline
  ```

  Confirmar que não há migration, alteração de schema, prompt de IA, action desnecessária ou arquivo de teste fora de `tests/unit`/`tests/e2e`.

### Step 6: Report the behavioral outcome

- [ ] Entregar ao usuário um resumo objetivo com:

  - CRM ausente nos níveis 1–3 e presente nos níveis 4–5;
  - briefing específico visível somente na fase `briefing`;
  - troca de nível sempre iniciando nova tentativa em `briefing`;
  - falha de persistência preservando o contexto anterior;
  - comandos de validação executados e respectivos resultados.
