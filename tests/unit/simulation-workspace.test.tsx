import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordCrmFieldAction } from "@/actions/crm";
import { setPhaseAction } from "@/actions/game";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { LEVELS, getPhaseLabel } from "@/helpers/game/levels";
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
  fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));

  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(chatInput(container).disabled).toBe(false);
  });
}

async function selectOption(trigger: HTMLElement, optionName: string) {
  await waitFor(() => expect(trigger.hasAttribute("disabled")).toBe(false));
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const option = await screen.findByRole("option", { name: optionName });
  fireEvent.keyDown(option, { key: "Enter" });
}

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  vi.mocked(recordCrmFieldAction).mockReset();
  vi.mocked(setPhaseAction).mockReset();
  vi.unstubAllGlobals();
});

describe("SimulationWorkspace", () => {
  it("lets an SDR leave briefing through the guided phases without calling chat", async () => {
    const briefing = { ...journey, phase: "briefing" as const };
    setPhaseActionMock.mockResolvedValue({ ok: true, journey: { ...journey, phase: "warmup" } });
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    render(<SimulationWorkspace initialJourney={briefing} />);
    expect(screen.queryByRole("button", { name: "Enviar mensagem" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Iniciar aquecimento" }));
    await waitFor(() => expect(setPhaseActionMock).toHaveBeenCalledWith({ action: "set-phase", levelId: 1, phase: "warmup" }));
    await waitFor(() => expect(screen.getAllByRole("textbox").length).toBe(LEVELS[1].warmup.length));
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks an empty chat submission", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<SimulationWorkspace initialJourney={journey} />);

    expect((screen.getByRole("button", { name: "Enviar mensagem" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps an intermediate attempt across sends and assigns a distinct turn to each", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(finalResponse(61, journey)));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<SimulationWorkspace initialJourney={journey} />);
    fireEvent.change(chatInput(container), { target: { value: "primeira pergunta" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    await waitFor(() => expect(chatInput(container).disabled).toBe(false));
    fireEvent.change(chatInput(container), { target: { value: "segunda pergunta" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const first = JSON.parse(fetchMock.mock.calls[0][1].body);
    const second = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(first.sessionId).toBe(second.sessionId);
    expect(first.turnId).toEqual(expect.any(String));
    expect(first.turnId).not.toBe(second.turnId);
    expect(first.currentPatience).toBeUndefined();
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
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(chatInput(container).disabled).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: "Interromper resposta" }));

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
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(chatInput(container).disabled).toBe(false);
    });

    fireEvent.change(chatInput(container), { target: { value: "segunda" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("progressbar")).toBeNull();
      expect(screen.getByRole("combobox", { name: "Nível" }).textContent).toBe(LEVELS[5].title);
      expect(screen.getByRole("combobox", { name: "Fase" }).textContent).toBe(getPhaseLabel("briefing"));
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
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar sessão" }));

    expect(crmInput.value).toBe("");
    expect(chatInput(container).value).toBe("");
  });

  it("persists an admin level change and starts the returned journey", async () => {
    const nextJourney = { ...levelFourJourney, phase: "briefing" as const };
    setPhaseActionMock.mockResolvedValue({ ok: true, journey: nextJourney });
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);
    const [levelSelect, phaseSelect] = screen.getAllByRole("combobox");

    await selectOption(levelSelect, LEVELS[4].title);

    await waitFor(() => {
      expect(setPhaseActionMock).toHaveBeenCalledWith({
        action: "set-phase",
        levelId: 4,
        phase: "briefing",
      });
      expect(levelSelect.textContent).toBe(LEVELS[4].title);
      expect(phaseSelect.textContent).toBe(getPhaseLabel("briefing"));
    });
  });

  it("persists an admin phase change without replacing the current level", async () => {
    const nextJourney = { ...levelFourJourney, phase: "warmup" as const };
    setPhaseActionMock.mockResolvedValue({ ok: true, journey: nextJourney });
    render(<SimulationWorkspace initialJourney={levelFourJourney} userRole="admin" />);
    const [levelSelect, phaseSelect] = screen.getAllByRole("combobox");

    await selectOption(phaseSelect, getPhaseLabel("warmup"));

    await waitFor(() => {
      expect(setPhaseActionMock).toHaveBeenCalledWith({
        action: "set-phase",
        levelId: 4,
        phase: "warmup",
      });
      expect(levelSelect.textContent).toBe(LEVELS[4].title);
      expect(phaseSelect.textContent).toBe(getPhaseLabel("warmup"));
    });
  });

  it("keeps admin selectors unchanged when journey persistence fails", async () => {
    setPhaseActionMock.mockResolvedValue({ ok: false, error: "failed" });
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);
    const [levelSelect, phaseSelect] = screen.getAllByRole("combobox");

    await selectOption(levelSelect, LEVELS[4].title);

    await waitFor(() => {
      expect(setPhaseActionMock).toHaveBeenCalledTimes(1);
    });
    expect(levelSelect.textContent).toBe(LEVELS[1].title);

    await selectOption(phaseSelect, getPhaseLabel("warmup"));

    await waitFor(() => {
      expect(setPhaseActionMock).toHaveBeenCalledTimes(2);
    });
    expect(phaseSelect.textContent).toBe(getPhaseLabel("simulation"));
  });

  it("allocates an attempt on the first CRM edit before any chat request", async () => {
    recordCrmFieldActionMock.mockResolvedValue({ ok: true });
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    render(<SimulationWorkspace initialJourney={levelFourJourney} />);
    const field = screen.getByRole("textbox", { name: "Dor" });
    fireEvent.change(field, { target: { value: "primeira edição" } }); fireEvent.blur(field);
    await waitFor(() => expect(recordCrmFieldActionMock).toHaveBeenCalledWith(expect.objectContaining({ sessionId: expect.any(String), field: "pain", crmState: expect.objectContaining({ pain: "primeira edição" }) })));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("queues CRM edits during generation and persists them after the active turn", async () => {
    let resolveResponse!: (value: Response) => void;
    const fetchMock = vi.fn((_url: string, _init: RequestInit) => new Promise<Response>((resolve) => { resolveResponse = resolve; }));
    recordCrmFieldActionMock.mockResolvedValue({ ok: true }); vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<SimulationWorkspace initialJourney={levelFourJourney} />);
    fireEvent.change(chatInput(container), { target: { value: "pergunta" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const field = screen.getByRole("textbox", { name: "Dor" });
    fireEvent.change(field, { target: { value: "durante a resposta" } }); fireEvent.blur(field);
    expect(recordCrmFieldActionMock).not.toHaveBeenCalled();
    resolveResponse(finalResponse(61, levelFourJourney));
    await waitFor(() => expect(recordCrmFieldActionMock).toHaveBeenCalledWith(expect.objectContaining({ sessionId: JSON.parse(fetchMock.mock.calls[0][1].body as string).sessionId, crmState: expect.objectContaining({ pain: "durante a resposta" }) })));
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
