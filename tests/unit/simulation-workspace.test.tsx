import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import type { UserJourney } from "@/types/domain";

const { recordCrmFieldActionMock, setPhaseActionMock } = vi.hoisted(() => ({
  recordCrmFieldActionMock: vi.fn(),
  setPhaseActionMock: vi.fn(),
}));

vi.mock("@/actions/crm", () => ({
  recordCrmFieldAction: recordCrmFieldActionMock,
}));

vi.mock("@/actions/game", () => ({
  setPhaseAction: setPhaseActionMock,
}));

const journey: UserJourney = {
  id: "journey-1",
  userId: "user-1",
  currentLevel: 1,
  phase: "simulation",
  bossFightsUnlocked: {
    0: false,
    1: true,
    2: false,
    3: false,
    4: false,
    5: false,
  },
  recoveryWinsNeeded: 0,
  consecutiveSimulationWins: 0,
  completedLevels: [0],
};

const levelFourJourney: UserJourney = {
  ...journey,
  currentLevel: 4,
  completedLevels: [0, 1, 2, 3],
};

function journeyAt(
  currentLevel: 1 | 2 | 3 | 4 | 5,
  phase: UserJourney["phase"] = "simulation"
): UserJourney {
  return { ...journey, currentLevel, phase };
}

afterEach(() => {
  recordCrmFieldActionMock.mockReset();
  setPhaseActionMock.mockReset();
  vi.unstubAllGlobals();
});

describe("SimulationWorkspace journey controls", () => {
  it("shows the current level and phase as read-only state for SDR players", () => {
    render(<SimulationWorkspace initialJourney={journey} />);

    expect(screen.queryByRole("combobox", { name: "Nível" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Fase" })).toBeNull();
    expect(screen.getAllByText("Nível 1: Triagem").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Simulação").length).toBeGreaterThan(0);
  });

  it("keeps level and phase selectors available for admins", () => {
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);

    expect(screen.getByRole("combobox", { name: "Nível" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Fase" })).toBeTruthy();
  });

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

  it("persists an admin level change as a fresh briefing", async () => {
    const selectedJourney: UserJourney = {
      ...journey,
      currentLevel: 2,
      phase: "briefing",
    };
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

  it("clears the previous attempt after a successful level change", async () => {
    const responseBody = {
      evaluation: {
        currentPatience: 32,
        feedback: "Aprofunde a qualificação.",
        leadReplyText: "Ainda não falei com o diretor.",
      },
      journey: levelFourJourney,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        streamedResponse([`event: final\ndata: ${JSON.stringify(responseBody)}\n\n`])
      )
    );
    setPhaseActionMock.mockResolvedValue({
      ok: true,
      journey: journeyAt(5, "briefing"),
    });
    render(
      <SimulationWorkspace initialJourney={levelFourJourney} userRole="admin" />
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Dor" }), {
      target: { value: "Rampagem lenta" },
    });
    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), {
      target: { value: "Quem aprova essa iniciativa?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));

    await waitFor(() => {
      expect(screen.getByText("Ainda não falei com o diretor.")).toBeTruthy();
    });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("32");

    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), {
      target: { value: "Rascunho da tentativa anterior" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Nível" }), {
      target: { value: "5" },
    });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Nível 5: O Fechamento" })).toBeTruthy();
    });
    expect(screen.queryByText("Quem aprova essa iniciativa?")).toBeNull();
    expect(screen.queryByText("Ainda não falei com o diretor.")).toBeNull();
    expect(
      (screen.getByPlaceholderText("Digite a próxima abordagem do SDR") as HTMLTextAreaElement)
        .value
    ).toBe("");
    expect((screen.getByRole("textbox", { name: "Dor" }) as HTMLInputElement).value).toBe("");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("70");
    expect(screen.getByRole("region", { name: "Briefing do nível" })).toBeTruthy();
  });

  it("preserves the current attempt when level persistence fails", async () => {
    setPhaseActionMock.mockResolvedValue({
      ok: false,
      error: "Falha ao salvar fase.",
    });
    render(
      <SimulationWorkspace initialJourney={journeyAt(4)} userRole="admin" />
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Dor" }), {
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
    expect((screen.getByRole("textbox", { name: "Dor" }) as HTMLInputElement).value).toBe(
      "Rampagem lenta"
    );
    expect(
      (screen.getByPlaceholderText("Digite a próxima abordagem do SDR") as HTMLTextAreaElement)
        .value
    ).toBe("Rascunho preservado");
  });

  it("starts a fresh briefing locally when demo mode changes level", async () => {
    render(<SimulationWorkspace demoMode initialJourney={journeyAt(4)} />);

    fireEvent.change(screen.getByRole("textbox", { name: "Dor" }), {
      target: { value: "Rampagem lenta" },
    });
    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), {
      target: { value: "Rascunho do demo" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Nível" }), {
      target: { value: "5" },
    });

    expect(screen.getByRole("heading", { name: "Nível 5: O Fechamento" })).toBeTruthy();
    expect(
      (screen.getByRole("combobox", { name: "Fase" }) as HTMLSelectElement).value
    ).toBe("briefing");
    expect((screen.getByRole("textbox", { name: "Dor" }) as HTMLInputElement).value).toBe("");
    expect(
      (screen.getByPlaceholderText("Digite a próxima abordagem do SDR") as HTMLTextAreaElement)
        .value
    ).toBe("");
    expect(setPhaseActionMock).not.toHaveBeenCalled();
  });

  it("preserves attempt state when changing phase within the same level", async () => {
    setPhaseActionMock.mockResolvedValue({
      ok: true,
      journey: journeyAt(4, "warmup"),
    });
    render(
      <SimulationWorkspace initialJourney={journeyAt(4)} userRole="admin" />
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Dor" }), {
      target: { value: "Rampagem lenta" },
    });
    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), {
      target: { value: "Rascunho preservado" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Fase" }), {
      target: { value: "warmup" },
    });

    await waitFor(() => {
      expect(screen.getByText("Fase atualizada para Aquecimento.")).toBeTruthy();
    });
    expect((screen.getByRole("textbox", { name: "Dor" }) as HTMLInputElement).value).toBe(
      "Rampagem lenta"
    );
    expect(
      (screen.getByPlaceholderText("Digite a próxima abordagem do SDR") as HTMLTextAreaElement)
        .value
    ).toBe("Rascunho preservado");
  });

  it("starts the conversation in the lead voice instead of coaching the SDR", () => {
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);

    expect(
      screen.getByText("Olá. Pode começar — quero entender se esta conversa faz sentido para o meu contexto.")
    ).toBeTruthy();
    expect(screen.queryByText(/Comece entendendo contexto, impacto e critério/)).toBeNull();
  });

  it("does not expose level zero inside the simulation arena selector", () => {
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);

    const levelSelect = screen.getByRole("combobox", { name: "Nível" });

    expect(
      within(levelSelect).queryByRole("option", {
        name: "Nível 0: Fundamentos",
      })
    ).toBeNull();
    expect(
      within(levelSelect).getByRole("option", {
        name: "Nível 1: Triagem",
      })
    ).toBeTruthy();
  });

  it("sends a completed simulation SSE response through the workspace request", async () => {
    const responseBody = {
      evaluation: {
        currentPatience: 64,
        feedback: "Boa investigação de contexto.",
        leadReplyText: "Agora entendo o valor da conversa.",
      },
      journey: levelFourJourney,
    };
    const fetchMock = vi.fn().mockResolvedValue(
      streamedResponse([
        `event: final\ndata: ${JSON.stringify(responseBody)}\n\n`,
      ])
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<SimulationWorkspace initialJourney={levelFourJourney} userRole="admin" />);

    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), {
      target: { value: "Como essa prioridade afeta sua equipe?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Agora entendo o valor da conversa.")).toBeTruthy();
      expect(screen.getByText("Boa investigação de contexto.")).toBeTruthy();
    });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      currentPatience: 70,
      levelId: 4,
      message: "Como essa prioridade afeta sua equipe?",
      phase: "simulation",
    });
  });

  it("records CRM telemetry only after a session exists and the field meaningfully changes", async () => {
    recordCrmFieldActionMock.mockResolvedValue({ ok: true });
    render(<SimulationWorkspace initialJourney={levelFourJourney} userRole="admin" />);

    const painField = screen.getByRole("textbox", { name: "Dor" });
    fireEvent.change(painField, { target: { value: "  Meta não atingida  " } });
    fireEvent.blur(painField);
    expect(recordCrmFieldActionMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reiniciar sessão" }));
    const restartedPainField = screen.getByRole("textbox", { name: "Dor" });
    expect((restartedPainField as HTMLInputElement).value).toBe("");
    fireEvent.change(restartedPainField, { target: { value: "  Meta não atingida  " } });
    fireEvent.blur(restartedPainField);

    await waitFor(() => {
      expect(recordCrmFieldActionMock).toHaveBeenCalledWith(
        expect.objectContaining({
          field: "pain",
          levelId: 4,
          valueLength: 17,
        })
      );
    });

    fireEvent.blur(restartedPainField);
    expect(recordCrmFieldActionMock).toHaveBeenCalledTimes(1);
  });
});

function streamedResponse(chunks: string[]) {
  const encoder = new TextEncoder();

  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    })
  );
}
