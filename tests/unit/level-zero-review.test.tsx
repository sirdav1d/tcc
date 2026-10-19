import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import type { UserJourney } from "@/types/domain";
import { buildAttempt } from "./support/attempt";
import { logisticsExample } from "./support/level-zero-examples";
import { LEVELS } from "@/constants/levels";
import { openSelect, selectOption } from "./support/select";
import { advanceToLevelZeroCrmForm, solveLevelZeroPractice } from "./support/level-zero-ui";

vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: vi.fn(async () => ({ ok: true, example: logisticsExample })) }));

const { completeMock, phaseMock, crmMock } = vi.hoisted(() => ({
  completeMock: vi.fn(), phaseMock: vi.fn(), crmMock: vi.fn(),
}));
vi.mock("@/actions/game", () => ({ completeLevelZeroAction: completeMock, setPhaseAction: phaseMock }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: crmMock }));
vi.mock("canvas-confetti", async () => (await import("./support/level-zero-ui")).createConfettiMock());

const journey: UserJourney = {
  version: 0,
  id: "review-journey", userId: "review-user", currentLevel: 4, phase: "simulation",
  completedLevels: [0, 1, 2, 3], consecutiveSimulationWins: 1, recoveryWinsNeeded: 1,
  bossFightsUnlocked: { 0: false, 1: true, 2: true, 3: true, 4: false, 5: false },
};

beforeEach(() => { Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() }); });

afterEach(() => { Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("level zero review from the arena", () => {
  it("opens foundations from the admin selector and closes without losing the arena draft or changing progression", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<SimulationWorkspace initialJourney={journey} initialAttempt={buildAttempt()} />);
    const level = screen.getByLabelText("Nível");
    const input = screen.getByPlaceholderText("Digite a próxima abordagem do SDR");
    fireEvent.change(input, { target: { value: "Pergunta em elaboração" } });
    fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Dor confirmada" } });
    level.focus();
    await selectOption(level, LEVELS[0].title);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(level));
    expect(level.textContent).toBe(LEVELS[4].title);
    expect(screen.getByLabelText("Nível").textContent).toBe(LEVELS[4].title);
    expect(input).toHaveProperty("value", "Pergunta em elaboração");
    expect(screen.getByLabelText("Dor")).toHaveProperty("value", "Dor confirmada");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(phaseMock).not.toHaveBeenCalled();
    expect(completeMock).not.toHaveBeenCalled();
    expect(crmMock).not.toHaveBeenCalled();
  });

  it("lets an SDR review and exit with Escape without unlocking other arena levels", async () => {
    render(<SimulationWorkspace initialJourney={journey} initialAttempt={buildAttempt()} />);
    const level = screen.getByLabelText("Nível");
    openSelect(level);
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([LEVELS[0].title, LEVELS[4].title]);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    level.focus();
    await selectOption(level, LEVELS[0].title);
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(level.textContent).toBe(LEVELS[4].title);
    expect(phaseMock).not.toHaveBeenCalled();
  });

  it("returns to the existing arena after completing the review without submitting a second completion", async () => {
    render(<SimulationWorkspace initialJourney={journey} initialAttempt={buildAttempt()} />);
    await selectOption(screen.getByLabelText("Nível"), LEVELS[0].title);
    await screen.findByRole("dialog");
    await completePractice();
    fireEvent.click(screen.getByRole("button", { name: "Voltar à arena" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByLabelText("Nível").textContent).toBe(LEVELS[4].title);
    expect(screen.getByLabelText("Nível").textContent).toBe(LEVELS[4].title);
    expect(completeMock).not.toHaveBeenCalled();
    expect(phaseMock).not.toHaveBeenCalled();
  });

  it("keeps first-time onboarding mandatory and ignores Escape", () => {
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Fechar" })).toBeNull();
    expect(completeMock).not.toHaveBeenCalled();
  });

  it("blocks opening a review while a model response is in flight", async () => {
    vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    })));
    render(<SimulationWorkspace initialJourney={journey} initialAttempt={buildAttempt()} />);
    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), { target: { value: "Qual o impacto?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    const level = screen.getByLabelText("Nível");
    await waitFor(() => expect(level).toHaveProperty("disabled", true));
    fireEvent.keyDown(level, { key: "ArrowDown" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Interromper resposta" }));
    await waitFor(() => expect(level).toHaveProperty("disabled", false));
  });
});

async function completePractice() {
  await advanceToLevelZeroCrmForm();
  fireEvent.click(screen.getByRole("button", { name: "Continuar para metodologia" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver mais" }));
  screen.getAllByTestId("methodology-flip-card").forEach((card) => fireEvent.click(card));
  fireEvent.click(screen.getByRole("button", { name: "Praticar BANT" }));
  solveLevelZeroPractice();
  fireEvent.click(screen.getByRole("button", { name: "Concluir" }));
}
