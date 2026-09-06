import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import type { UserJourney } from "@/types/domain";
import { levelZeroEvidence } from "./support/level-zero";
import { logisticsExample } from "./support/level-zero-examples";

vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: vi.fn(async () => ({ ok: true, example: logisticsExample })) }));

const { completeMock, phaseMock, crmMock } = vi.hoisted(() => ({
  completeMock: vi.fn(), phaseMock: vi.fn(), crmMock: vi.fn(),
}));
vi.mock("@/actions/game", () => ({ completeLevelZeroAction: completeMock, setPhaseAction: phaseMock }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: crmMock }));
vi.mock("canvas-confetti", () => ({
  default: Object.assign(vi.fn(), { create: () => Object.assign(vi.fn(), { reset: vi.fn() }) }),
}));

const journey: UserJourney = {
  id: "review-journey", userId: "review-user", currentLevel: 4, phase: "simulation",
  completedLevels: [0, 1, 2, 3], consecutiveSimulationWins: 1, recoveryWinsNeeded: 1,
  bossFightsUnlocked: { 0: false, 1: true, 2: true, 3: true, 4: false, 5: false },
};

afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("level zero review from the arena", () => {
  it("opens foundations from the admin selector and closes without losing the arena draft or changing progression", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);
    const level = screen.getByLabelText("Nível");
    const input = screen.getByPlaceholderText("Digite a próxima abordagem do SDR");
    fireEvent.change(input, { target: { value: "Pergunta em elaboração" } });
    fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Dor confirmada" } });
    level.focus();
    fireEvent.change(level, { target: { value: "0" } });
    expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(level));
    expect(level).toHaveProperty("value", "4");
    expect(screen.getByLabelText("Fase")).toHaveProperty("value", "simulation");
    expect(input).toHaveProperty("value", "Pergunta em elaboração");
    expect(screen.getByLabelText("Dor")).toHaveProperty("value", "Dor confirmada");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(phaseMock).not.toHaveBeenCalled();
    expect(completeMock).not.toHaveBeenCalled();
    expect(crmMock).not.toHaveBeenCalled();
  });

  it("lets an SDR review and exit with Escape without unlocking other arena levels", async () => {
    render(<SimulationWorkspace initialJourney={journey} />);
    const level = screen.getByLabelText("Nível");
    expect(within(level).getAllByRole("option").map((option) => option.getAttribute("value"))).toEqual(["0", "4"]);
    level.focus();
    fireEvent.change(level, { target: { value: "0" } });
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(level).toHaveProperty("value", "4");
    expect(phaseMock).not.toHaveBeenCalled();
  });

  it("returns to the existing arena after completing the review without submitting a second completion", async () => {
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);
    fireEvent.change(screen.getByLabelText("Nível"), { target: { value: "0" } });
    await screen.findByRole("dialog");
    await completePractice();
    fireEvent.click(screen.getByRole("button", { name: "Voltar à arena" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByLabelText("Nível")).toHaveProperty("value", "4");
    expect(screen.getByLabelText("Fase")).toHaveProperty("value", "simulation");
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
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);
    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), { target: { value: "Qual o impacto?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    const level = screen.getByLabelText("Nível");
    await waitFor(() => expect(level).toHaveProperty("disabled", true));
    fireEvent.change(level, { target: { value: "0" } });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Interromper resposta" }));
    await waitFor(() => expect(level).toHaveProperty("disabled", false));
  });
});

async function completePractice() {
  fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
  await screen.findByRole("button", { name: "Avançar" });
  fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));
  screen.getAllByTestId("disc-flip-card").forEach((card) => fireEvent.click(card));
  fireEvent.click(screen.getByRole("button", { name: /CRM/ }));
  fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));
  const values = Object.values(levelZeroEvidence.leadDraft);
  for (const value of values) {
    fireEvent.change(within(screen.getByRole("dialog")).getByRole("textbox"), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: /Próximo|Revisar registro/ }));
  }
  fireEvent.click(screen.getByRole("button", { name: "Continuar para metodologia" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver mais" }));
  screen.getAllByTestId("methodology-flip-card").forEach((card) => fireEvent.click(card));
  fireEvent.click(screen.getByRole("button", { name: "Praticar BANT" }));
  const questions = within(screen.getByRole("dialog")).getAllByRole("combobox");
  Object.values(levelZeroEvidence.answers).forEach((answer, index) => {
    fireEvent.change(questions[index], { target: { value: answer } });
  });
  fireEvent.click(screen.getByRole("button", { name: "Conferir respostas" }));
  fireEvent.click(screen.getByRole("button", { name: "Concluir" }));
}
