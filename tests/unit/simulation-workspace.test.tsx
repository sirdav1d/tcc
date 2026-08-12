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

  it("persists an admin level selection before using the selected arena", async () => {
    const selectedJourney: UserJourney = {
      ...journey,
      currentLevel: 2,
      phase: "simulation",
    };
    setPhaseActionMock.mockResolvedValue({ ok: true, journey: selectedJourney });
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);

    fireEvent.change(screen.getByRole("combobox", { name: "Nível" }), {
      target: { value: "2" },
    });

    await waitFor(() => {
      expect(screen.getByText("Nível atualizado para Nível 2: Dor.")).toBeTruthy();
      expect(screen.getByRole("heading", { name: "Nível 2: Dor" })).toBeTruthy();
    });
    expect(setPhaseActionMock).toHaveBeenCalledWith({
      action: "set-phase",
      levelId: 2,
      phase: "simulation",
    });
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
    fireEvent.blur(painField);

    await waitFor(() => {
      expect(recordCrmFieldActionMock).toHaveBeenCalledWith(
        expect.objectContaining({
          field: "pain",
          levelId: 4,
          valueLength: 17,
        })
      );
    });

    fireEvent.blur(painField);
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
