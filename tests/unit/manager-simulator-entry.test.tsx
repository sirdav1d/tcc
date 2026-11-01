import type { CompanyContextSummary } from "@/types/domain";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { LEVELS } from "@/constants/levels";
import { LEVEL_ZERO_MATCHES } from "@/constants/level-zero";
import { logisticsExample } from "./support/level-zero-examples";
import { buildAttempt } from "./support/attempt";
import type { GameLevelId, UserJourney } from "@/types/domain";

const companyContext: CompanyContextSummary = { market: "SaaS B2B", icpCriteria: { segments: ["B2B"], size: null, redFlags: [] }, canConfigure: false, productPainPoints: [], commonObjections: [], averageTicket: 0, decisionCriteria: [] };

const { phase, crm } = vi.hoisted(() => ({ phase: vi.fn(), crm: vi.fn() }));
vi.mock("@/actions/game", () => ({ setPhaseAction: phase, completeLevelZeroAction: vi.fn() }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: crm }));
vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: vi.fn(async () => ({ ok: true, example: logisticsExample })) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("canvas-confetti", async () => (await import("./support/level-zero-ui")).createConfettiMock());

const journey: UserJourney = {
  version: 3, id: "manager-journey", userId: "manager", currentLevel: 0, phase: "briefing",
  completedLevels: [], consecutiveSimulationWins: 0, recoveryWinsNeeded: 0,
  bossFightsUnlocked: { 0: false, 1: false, 2: false, 3: false, 4: false, 5: false },
};

beforeEach(() => {
  phase.mockReset();
  crm.mockReset();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView"));

function moduleCard(level: GameLevelId) {
  return screen.getByRole("button", { name: `Abrir módulo: ${LEVELS[level].title.split(": ")[1]}` });
}

async function finishFoundations() {
  fireEvent.click(moduleCard(0));
  await screen.findByRole("tab", { name: "Papel do SDR" });
  const next = () => fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
  next(); next();
  screen.getAllByRole("button", { pressed: false }).forEach((card) => fireEvent.click(card));
  next();
  screen.getAllByRole("button", { pressed: false }).forEach((card) => fireEvent.click(card));
  next(); next();
  await screen.findByRole("textbox", { name: "Empresa" });
  next();
  for (const [index, question] of LEVEL_ZERO_MATCHES.entries()) {
    const answer = question.options.find((option) => option.value === question.answer)!;
    fireEvent.click(screen.getByRole("radio", { name: answer.label }));
    fireEvent.click(screen.getByRole("button", { name: "Conferir resposta" }));
    fireEvent.click(screen.getByRole("button", { name: index === LEVEL_ZERO_MATCHES.length - 1 ? "Concluir" : "Próxima" }));
  }
  return screen.getByRole("button", { name: "Avançar para o nível 1" });
}

describe("manager module catalog", () => {
  it.each([0, 2, 5] as const)("starts on the six-module catalog when the saved level is %s", (currentLevel) => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, currentLevel }} canTestAllLevels />);
    expect(screen.getAllByRole("button", { name: /^Abrir módulo:/ })).toHaveLength(6);
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(phase).not.toHaveBeenCalled();
  });

  it("reviews foundations and returns focus to its module without changing the journey", async () => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} canTestAllLevels />);
    const open = moduleCard(0);
    fireEvent.click(open);
    expect(await screen.findByRole("tab", { name: "Papel do SDR" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sair da revisão" }));
    await waitFor(() => expect(document.activeElement).toBe(open));
    expect(screen.getAllByRole("button", { name: /^Abrir módulo:/ })).toHaveLength(6);
    expect(phase).not.toHaveBeenCalled();
  });

  it("confirms another module on the server before opening its briefing and supports returning to the catalog", async () => {
    phase.mockResolvedValue({ ok: true, journey: { ...journey, currentLevel: 2, phase: "briefing", version: 4 } });
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} canTestAllLevels />);
    fireEvent.click(moduleCard(2));
    await screen.findByRole("region", { name: "Briefing do nível" });
    expect(phase).toHaveBeenCalledWith({ action: "set-phase", levelId: 2, phase: "briefing", expectedJourneyVersion: 3, adminOverride: true });
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
    expect(screen.getAllByRole("button", { name: /^Abrir módulo:/ })).toHaveLength(6);
    expect(phase).toHaveBeenCalledTimes(1);
  });

  it("advances from foundation completion to level one only after server confirmation and prevents duplicate navigation", async () => {
    let resolve!: (value: unknown) => void;
    phase.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} canTestAllLevels />);
    const advance = await finishFoundations();
    fireEvent.click(advance);
    expect(advance).toHaveProperty("disabled", true);
    fireEvent.click(advance);
    expect(screen.queryByRole("region", { name: "Briefing do nível" })).toBeNull();
    await waitFor(() => expect(phase).toHaveBeenCalledTimes(1));
    expect(phase).toHaveBeenCalledWith({ action: "set-phase", levelId: 1, phase: "briefing", expectedJourneyVersion: 3, adminOverride: true });
    await act(async () => resolve({ ok: true, journey: { ...journey, currentLevel: 1, phase: "briefing", version: 4 } }));
    expect(await screen.findByRole("region", { name: "Briefing do nível" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Papel do SDR" })).toBeNull();
  });

  it("preserves foundation completion when level-one navigation fails and allows retrying", async () => {
    phase.mockResolvedValueOnce({ ok: false, error: "Não foi possível abrir o módulo." });
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} canTestAllLevels />);
    const advance = await finishFoundations();
    fireEvent.click(advance);
    expect(await screen.findByRole("alert")).toBeTruthy();
    await waitFor(() => expect(advance).toHaveProperty("disabled", false));
    expect(screen.getByRole("tab", { name: "Prática" }).getAttribute("aria-selected")).toBe("true");
    phase.mockResolvedValueOnce({ ok: true, journey: { ...journey, currentLevel: 1, phase: "briefing", version: 4 } });
    fireEvent.click(advance);
    expect(await screen.findByRole("region", { name: "Briefing do nível" })).toBeTruthy();
    expect(phase).toHaveBeenCalledTimes(2);
  });

  it("resumes the current attempt and preserves conversation and CRM drafts through the catalog", () => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, currentLevel: 4, phase: "simulation" }} initialAttempt={buildAttempt()} canTestAllLevels />);
    fireEvent.click(moduleCard(4));
    const message = screen.getByLabelText("Mensagem ao lead");
    fireEvent.change(message, { target: { value: "Pergunta em elaboração" } });
    fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Dor confirmada" } });
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
    fireEvent.click(moduleCard(4));
    expect(screen.getByLabelText("Mensagem ao lead")).toBe(message);
    expect(message).toHaveProperty("value", "Pergunta em elaboração");
    expect(screen.getByLabelText("Dor")).toHaveProperty("value", "Dor confirmada");
    expect(phase).not.toHaveBeenCalled();
  });

  it.each(["briefing", "warmup", "simulation", "boss"] as const)("returns from %s preparation without changing the journey", (currentPhase) => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, currentLevel: 2, phase: currentPhase }} canTestAllLevels />);
    const open = moduleCard(2);
    fireEvent.click(open);
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
    expect(screen.getAllByRole("button", { name: /^Abrir módulo:/ })).toHaveLength(6);
    expect(phase).not.toHaveBeenCalled();
  });

  it("returns from a completed attempt without acknowledging or discarding its result", () => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, currentLevel: 2, phase: "simulation" }} initialAttempt={buildAttempt({ levelId: 2, status: "completed" })} canTestAllLevels />);
    fireEvent.click(moduleCard(2));
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
    fireEvent.click(moduleCard(2));
    expect(screen.getByRole("button", { name: "Ver conversa" })).toBeTruthy();
    expect(phase).not.toHaveBeenCalled();
  });

  it("keeps the catalog and unsaved CRM when saving fails before another module", async () => {
    crm.mockResolvedValue({ ok: false, error: "Falha ao salvar" });
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, currentLevel: 4, phase: "simulation" }} initialAttempt={buildAttempt()} canTestAllLevels />);
    fireEvent.click(moduleCard(4));
    fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Informação a preservar" } });
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
    fireEvent.click(moduleCard(5));
    await screen.findByRole("alert");
    expect(phase).not.toHaveBeenCalled();
    fireEvent.click(moduleCard(4));
    expect(screen.getByLabelText("Dor")).toHaveProperty("value", "Informação a preservar");
  });
});
