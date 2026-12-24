import type { CompanyContextSummary } from "@/types/domain";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import type { UserJourney } from "@/types/domain";
import { buildAttempt } from "./support/attempt";
import { logisticsExample } from "./support/level-zero-examples";
import { openSimulationActions, selectSimulationAction } from "./support/simulation-ui";

const companyContext: CompanyContextSummary = { market: "SaaS B2B", icpCriteria: { segments: ["B2B"], size: null, redFlags: [] }, canConfigure: false, productPainPoints: [], commonObjections: [], averageTicket: 0, decisionCriteria: [] };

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
  it("opens foundations from the actions menu and closes without losing the arena draft or changing progression", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={buildAttempt()} />);
    const level = screen.getByRole("button", { name: "Ações da conversa" });
    const input = screen.getByPlaceholderText("Digite a próxima abordagem do SDR");
    fireEvent.change(input, { target: { value: "Pergunta em elaboração" } });
    fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Dor confirmada" } });
    level.focus();
    await selectSimulationAction("Revisar fundamentos");
    expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(level));
    expect(input).toHaveProperty("value", "Pergunta em elaboração");
    expect(screen.getByLabelText("Dor")).toHaveProperty("value", "Dor confirmada");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(phaseMock).not.toHaveBeenCalled();
    expect(completeMock).not.toHaveBeenCalled();
    expect(crmMock).not.toHaveBeenCalled();
  });

  it("lets an SDR review and exit with Escape without unlocking other arena levels", async () => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={buildAttempt()} />);
    const level = screen.getByRole("button", { name: "Ações da conversa" });
    expect(screen.queryByLabelText("Nível")).toBeNull();
    expect(screen.getByRole("tab", { name: /Desafio/ })).toHaveProperty("disabled", true);
    level.focus();
    await selectSimulationAction("Revisar fundamentos");
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(phaseMock).not.toHaveBeenCalled();
  });

  it("returns to the existing arena after closing the foundations drawer without completing the level", async () => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={buildAttempt()} />);
    const input = screen.getByPlaceholderText("Digite a próxima abordagem do SDR");
    await selectSimulationAction("Revisar fundamentos");
    await screen.findByRole("dialog", { name: "Fundamentos" });
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByPlaceholderText("Digite a próxima abordagem do SDR")).toBe(input);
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

  it("allows opening a review while a model response is in flight", async () => {
    vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    })));
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={buildAttempt()} />);
    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), { target: { value: "Qual o impacto?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), { target: { value: "E quem decide?" } });
    await openSimulationActions();
    const review = screen.getByRole("menuitem", { name: "Revisar fundamentos" });
    expect(review.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(review);
    const drawer = await screen.findByRole("dialog", { name: "Fundamentos" });
    expect(screen.getByPlaceholderText("Digite a próxima abordagem do SDR")).toHaveProperty("value", "E quem decide?");
    fireEvent.keyDown(drawer, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await openSimulationActions();
    expect(screen.getByRole("menuitem", { name: "Revisar fundamentos" }).getAttribute("aria-disabled")).not.toBe("true");
  });
});
