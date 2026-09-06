import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { recordCrmFieldAction } from "@/actions/crm";
import { setPhaseAction } from "@/actions/game";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { SimulationChat } from "@/components/simulation/simulation-workspace-panels";
import { LEVELS } from "@/helpers/game/levels";
import type { UserJourney } from "@/types/domain";

const { recordCrmFieldActionMock, setPhaseActionMock } = vi.hoisted(() => ({
  recordCrmFieldActionMock: vi.fn(),
  setPhaseActionMock: vi.fn(),
}));

vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: recordCrmFieldActionMock }));
vi.mock("@/actions/game", () => ({ setPhaseAction: setPhaseActionMock }));

const journey: UserJourney = {
  id: "journey-1",
  userId: "user-1",
  currentLevel: 1,
  phase: "simulation",
  bossFightsUnlocked: { 0: false, 1: true, 2: false, 3: false, 4: false, 5: false },
  recoveryWinsNeeded: 0,
  consecutiveSimulationWins: 0,
  completedLevels: [0],
};

const levelFourJourney: UserJourney = {
  ...journey,
  currentLevel: 4,
  completedLevels: [0, 1, 2, 3],
};

const levelFiveJourney: UserJourney = {
  ...levelFourJourney,
  currentLevel: 5,
  phase: "briefing",
  completedLevels: [0, 1, 2, 3, 4],
};

function journeyAt(levelId: 1 | 2 | 3 | 4 | 5): UserJourney {
  return { ...journey, currentLevel: levelId };
}

function chatInput(container: HTMLElement) {
  return container.querySelector<HTMLTextAreaElement>("textarea")!;
}

function finalResponse(currentPatience: number, nextJourney: UserJourney) {
  const encoder = new TextEncoder();
  const payload = {
    evaluation: {
      currentPatience,
      feedback: "feedback",
      leadReplyText: "reply",
    },
    journey: nextJourney,
  };

  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`event: final\ndata: ${JSON.stringify(payload)}\n\n`));
        controller.close();
      },
    })
  );
}

async function createSessionAfterStreamFailure(container: HTMLElement, fetchMock: ReturnType<typeof vi.fn>) {
  fireEvent.change(chatInput(container), { target: { value: "pergunta" } });
  fireEvent.click(screen.getAllByRole("button")[0]);

  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(chatInput(container).disabled).toBe(false);
  });
}

afterEach(() => {
  vi.mocked(recordCrmFieldAction).mockReset();
  vi.mocked(setPhaseAction).mockReset();
  vi.unstubAllGlobals();
});

describe("SimulationWorkspace", () => {
  it("disables submission while a non-streaming transition is still pending", () => {
    render(<SimulationChat model={{
      bossLocked: false,
      feedback: "retry pending",
      input: "Qual impacto?",
      isBusy: true,
      isStreaming: false,
      level: LEVELS[1],
      messages: [],
      phase: "simulation",
      streamState: { status: "error", message: "quota" },
      onCancel: vi.fn(),
      onInputChange: vi.fn(),
      onSubmit: vi.fn(),
    }} />);

    expect(screen.getByRole("button", { name: "Enviar mensagem" })).toHaveProperty("disabled", true);
  });

  it("keeps input and patience after quota failure and retries with a fresh uncommitted session", async () => {
    const quota = {
      error: "Limite mensal",
      aiUsage: {
        href: "/perfil",
        code: "ai-limit-reached",
        error: "Limite mensal",
        limit: null,
        used: null,
        renewsAt: null,
      },
    };
    const response = new Response(`event: error\ndata: ${JSON.stringify(quota)}\n\n`);
    const fetchMock = vi.fn().mockResolvedValueOnce(response).mockResolvedValueOnce(finalResponse(80, journey));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<SimulationWorkspace initialJourney={journey} />);
    const sendButton = screen.getByRole("button", { name: "Enviar mensagem" });
    fireEvent.change(chatInput(container), { target: { value: "Qual impacto na operação?" } });
    fireEvent.click(sendButton);
    expect((await screen.findByRole("link", { name: /consumo/ })).getAttribute("href")).toBe("/perfil");
    expect(screen.getByTestId("ai-quota-used").textContent).toBe("Não confirmado");
    expect(screen.getByTestId("ai-quota-limit").textContent).toBe("Não confirmado");
    expect(screen.getByTestId("ai-quota-renews-at").textContent).toBe("Não confirmado");
    expect(chatInput(container).value).toBe("Qual impacto na operação?");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("70");
    await waitFor(() => expect(chatInput(container)).toHaveProperty("disabled", false));
    fireEvent.click(sendButton);
    await waitFor(() => expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("80"));
    const first = JSON.parse(fetchMock.mock.calls[0][1].body);
    const retry = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(retry.sessionId).not.toBe(first.sessionId);
    expect(retry.message).toBe(first.message);
    expect(chatInput(container).value).toBe("");
  });
  it("blocks an empty chat submission", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<SimulationWorkspace initialJourney={journey} />);

    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("interrupts an active request and restores the chat control", async () => {
    const fetchMock = vi.fn((_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        });
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<SimulationWorkspace initialJourney={journey} />);

    fireEvent.change(chatInput(container), { target: { value: "pergunta" } });
    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(chatInput(container).disabled).toBe(true);
    });

    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => {
      expect((fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
      expect(chatInput(container).disabled).toBe(false);
    });
  });

  it("permits a retry after a failed stream and applies the next SSE result", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(finalResponse(52, levelFiveJourney));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <SimulationWorkspace initialJourney={levelFourJourney} userRole="admin" />
    );

    fireEvent.change(chatInput(container), { target: { value: "primeira" } });
    fireEvent.click(screen.getAllByRole("button")[0]);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(chatInput(container).disabled).toBe(false);
    });

    fireEvent.change(chatInput(container), { target: { value: "segunda" } });
    fireEvent.click(screen.getAllByRole("button")[0]);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("52");
      expect((screen.getAllByRole("combobox")[0] as HTMLSelectElement).value).toBe("5");
      expect((screen.getAllByRole("combobox")[1] as HTMLSelectElement).value).toBe("briefing");
    });
  });

  it("renders an editable CRM field only for levels that require CRM execution", () => {
    const first = render(<SimulationWorkspace initialJourney={journeyAt(3)} />);
    expect(screen.queryByRole("textbox", { name: "Dor" })).toBeNull();
    first.unmount();

    render(<SimulationWorkspace initialJourney={journeyAt(4)} />);
    const painField = screen.getByRole("textbox", { name: "Dor" }) as HTMLInputElement;
    fireEvent.change(painField, { target: { value: "valor" } });
    expect(painField.value).toBe("valor");
  });

  it("clears the current CRM and chat attempt when restarted", () => {
    const { container } = render(<SimulationWorkspace initialJourney={levelFourJourney} />);
    const crmInput = container.querySelectorAll<HTMLInputElement>("input")[2];

    fireEvent.change(crmInput, { target: { value: "valor" } });
    fireEvent.change(chatInput(container), { target: { value: "rascunho" } });
    fireEvent.click(screen.getAllByRole("button")[1]);

    expect(crmInput.value).toBe("");
    expect(chatInput(container).value).toBe("");
  });

  it("persists an admin level change and starts the returned journey", async () => {
    const nextJourney = { ...levelFourJourney, phase: "briefing" as const };
    setPhaseActionMock.mockResolvedValue({ ok: true, journey: nextJourney });
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);
    const [levelSelect, phaseSelect] = screen.getAllByRole("combobox") as HTMLSelectElement[];

    fireEvent.change(levelSelect, { target: { value: "4" } });

    await waitFor(() => {
      expect(setPhaseActionMock).toHaveBeenCalledWith({
        action: "set-phase",
        levelId: 4,
        phase: "briefing",
      });
      expect(levelSelect.value).toBe("4");
      expect(phaseSelect.value).toBe("briefing");
    });
  });

  it("persists an admin phase change without replacing the current level", async () => {
    const nextJourney = { ...levelFourJourney, phase: "warmup" as const };
    setPhaseActionMock.mockResolvedValue({ ok: true, journey: nextJourney });
    render(<SimulationWorkspace initialJourney={levelFourJourney} userRole="admin" />);
    const [levelSelect, phaseSelect] = screen.getAllByRole("combobox") as HTMLSelectElement[];

    fireEvent.change(phaseSelect, { target: { value: "warmup" } });

    await waitFor(() => {
      expect(setPhaseActionMock).toHaveBeenCalledWith({
        action: "set-phase",
        levelId: 4,
        phase: "warmup",
      });
      expect(levelSelect.value).toBe("4");
      expect(phaseSelect.value).toBe("warmup");
    });
  });

  it("keeps admin selectors unchanged when journey persistence fails", async () => {
    setPhaseActionMock.mockResolvedValue({ ok: false, error: "failed" });
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);
    const [levelSelect, phaseSelect] = screen.getAllByRole("combobox") as HTMLSelectElement[];

    fireEvent.change(levelSelect, { target: { value: "4" } });

    await waitFor(() => {
      expect(setPhaseActionMock).toHaveBeenCalledTimes(1);
    });
    expect(levelSelect.value).toBe("1");

    fireEvent.change(phaseSelect, { target: { value: "warmup" } });

    await waitFor(() => {
      expect(setPhaseActionMock).toHaveBeenCalledTimes(2);
    });
    expect(phaseSelect.value).toBe("simulation");
  });

  it("records changed CRM telemetry after a level-four session exists", async () => {
    recordCrmFieldActionMock.mockResolvedValue({ ok: true });
    const fetchMock = vi.fn().mockRejectedValue(new Error("network"));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<SimulationWorkspace initialJourney={levelFourJourney} />);

    await createSessionAfterStreamFailure(container, fetchMock);
    const painField = screen.getByRole("textbox", { name: "Dor" });
    fireEvent.change(painField, { target: { value: "  valor  " } });
    fireEvent.blur(painField);

    await waitFor(() => {
      expect(recordCrmFieldActionMock).toHaveBeenCalledWith(
        expect.objectContaining({
          levelId: 4,
          field: "pain",
          valueLength: 5,
          sessionId: expect.any(String),
        })
      );
    });

    fireEvent.blur(painField);
    expect(recordCrmFieldActionMock).toHaveBeenCalledTimes(1);
  });

  it("allows CRM telemetry to retry when the previous persistence fails", async () => {
    recordCrmFieldActionMock.mockResolvedValue({ ok: false, error: "failed" });
    const fetchMock = vi.fn().mockRejectedValue(new Error("network"));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<SimulationWorkspace initialJourney={levelFourJourney} />);

    await createSessionAfterStreamFailure(container, fetchMock);
    const painField = screen.getByRole("textbox", { name: "Dor" });
    fireEvent.change(painField, { target: { value: "valor" } });
    fireEvent.blur(painField);

    await waitFor(() => {
      expect(recordCrmFieldActionMock).toHaveBeenCalledTimes(1);
      expect(chatInput(container).disabled).toBe(false);
    });

    fireEvent.blur(painField);

    await waitFor(() => {
      expect(recordCrmFieldActionMock).toHaveBeenCalledTimes(2);
    });
  });
});
