import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SimulationPreparation } from "@/components/simulation/simulation-preparation";
import { SimulationStageTabs } from "@/components/simulation/simulation-stage-tabs";
import { SIMULATION_WINS_TO_UNLOCK } from "@/constants/game";
import { LEVELS } from "@/constants/levels";
import { PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";

const mocks = vi.hoisted(() => ({ phase: vi.fn(), start: vi.fn(), warmup: vi.fn(), refresh: vi.fn() }));
vi.mock("@/actions/game", () => ({ setPhaseAction: mocks.phase, submitWarmupAction: mocks.warmup }));
vi.mock("@/actions/simulation", () => ({ startSimulationAttemptAction: mocks.start }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView"));
const companyData = { productPainPoints: ["Onboarding lento"], commonObjections: ["Preço"], averageTicket: 1500, decisionCriteria: ["Garantia"] };
const callbacks = () => ({ onStarted: vi.fn(), onJourneyChanged: vi.fn(), onReviewFoundations: vi.fn(), canTestAllLevels: false, companyContext: { market: "SaaS B2B", icpCriteria: { segments: ["B2B"] as Array<"B2B" | "B2C">, size: null, redFlags: [] }, canConfigure: false, ...companyData } });

it.each([1, 2, 3, 4, 5] as const)("keeps level %i preparation outside the arena and advances using its persisted version", async (level) => {
  const journey = buildJourney({ currentLevel: level, phase: "briefing", version: 3 });
  const props = callbacks();
  mocks.phase.mockResolvedValue({ ok: true, journey: { ...journey, phase: "warmup", version: 4 } });
  render(<SimulationPreparation journey={journey} {...props} />);
  expect(screen.getByRole("region", { name: "Briefing do nível" })).toBeTruthy();
  expect(screen.getByRole("tab", { name: /Simulação/ })).toHaveProperty("disabled", true);
  expect(mocks.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
  await waitFor(() => expect(mocks.phase).toHaveBeenCalledWith({ action: "set-phase", levelId: level, phase: "warmup", expectedJourneyVersion: 3 }));
  expect(props.onJourneyChanged).toHaveBeenCalledWith(expect.objectContaining({ version: 4, phase: "warmup" }));
  expect(mocks.start).not.toHaveBeenCalled();
});

it("never enters the arena from an unconfirmed warmup", () => {
  render(<SimulationPreparation journey={buildJourney({ currentLevel: 1, phase: "warmup" })} {...callbacks()} />);
  fireEvent.click(screen.getByRole("tab", { name: /Simulação/ }));
  expect(screen.queryByRole("button", { name: "Avançar" })).toBeNull();
  expect(mocks.phase).not.toHaveBeenCalled();
  expect(mocks.start).not.toHaveBeenCalled();
});

it("starts a simulation only after an explicit action and exposes the confirmed attempt", async () => {
  const props = callbacks();
  const journey = buildJourney({ currentLevel: 4, phase: "simulation", version: 8 });
  const attempt = buildAttempt();
  mocks.start.mockResolvedValue({ ok: true, attempt });
  render(<SimulationPreparation journey={journey} {...props} />);
  expect(mocks.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Iniciar simulação" }));
  await waitFor(() => expect(props.onStarted).toHaveBeenCalledWith(attempt));
  expect(mocks.start).toHaveBeenCalledWith({ requestId: expect.any(String), expectedJourneyVersion: 8, phase: "simulation" });
});

it.each([false, true])("requires authoritative boss permission before starting (unlocked: %s)", async (unlocked) => {
  const props = callbacks();
  const journey = buildJourney({ currentLevel: 2, phase: "boss", bossFightsUnlocked: { ...buildJourney().bossFightsUnlocked, 2: unlocked } });
  mocks.start.mockResolvedValue({ ok: true, attempt: buildAttempt({ levelId: 2, phase: "boss" }) });
  render(<SimulationPreparation journey={journey} {...props} />);
  expect(screen.getByRole("heading", { name: LEVELS[2].boss!.title })).toBeTruthy();
  const button = screen.getByRole("button", { name: "Iniciar desafio" });
  expect(button).toHaveProperty("disabled", !unlocked);
  fireEvent.click(button);
  if (unlocked) await waitFor(() => expect(mocks.start).toHaveBeenCalledOnce());
  else expect(mocks.start).not.toHaveBeenCalled();
});

it("keeps a recovery boss unavailable until the required wins are confirmed", () => {
  const journey = buildJourney({ currentLevel: 2, phase: "boss", recoveryWinsNeeded: 1, bossFightsUnlocked: { ...buildJourney().bossFightsUnlocked, 2: true } });
  render(<SimulationPreparation journey={journey} {...callbacks()} />);
  const start = screen.getByRole("button", { name: "Iniciar desafio" });
  expect(start).toHaveProperty("disabled", true);
  fireEvent.click(start);
  expect(mocks.start).not.toHaveBeenCalled();
});

it("opens a manager-selected stage with the server-validated override", async () => {
  const journey = buildJourney({ currentLevel: 2, phase: "briefing", version: 6 });
  mocks.phase.mockResolvedValue({ ok: true, journey: { ...journey, currentLevel: 4, version: 7 } });
  render(<SimulationPreparation journey={journey} {...callbacks()} canTestAllLevels />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Desafio" }), { button: 0, ctrlKey: false });
  await waitFor(() => expect(mocks.phase).toHaveBeenCalledWith({ action: "set-phase", levelId: 2, phase: "boss", expectedJourneyVersion: 6, adminOverride: true }));
});

it("reviews foundations from preparation without mutating the current journey", async () => {
  const props = callbacks();
  render(<SimulationPreparation journey={buildJourney({ currentLevel: 2, phase: "simulation" })} {...props} canTestAllLevels />);
  fireEvent.click(screen.getByRole("button", { name: "Revisar fundamentos" }));
  expect(props.onReviewFoundations).toHaveBeenCalledOnce();
  expect(mocks.phase).not.toHaveBeenCalled();
});

it("uses the server-confirmed warmup version when advancing to simulation", async () => {
  const journey = buildJourney({ currentLevel: 1, phase: "warmup", version: 3 });
  const completed = { ...journey, version: 4, warmupCompletedLevels: [1] as const };
  const props = callbacks();
  mocks.warmup.mockResolvedValue({ ok: true, grade: { complete: true, incorrectIds: [] }, explanations: {}, journey: { ...completed, warmupCompletedLevels: [1] } });
  mocks.phase.mockResolvedValue({ ok: true, journey: { ...completed, warmupCompletedLevels: [1], phase: "simulation", version: 5 } });
  const view = render(<SimulationPreparation journey={journey} {...props} />);
  fireEvent.click(screen.getAllByRole("radio")[0]);
  fireEvent.click(screen.getByRole("button", { name: "Conferir resposta" }));
  await waitFor(() => expect(props.onJourneyChanged).toHaveBeenCalledOnce());
  view.rerender(<SimulationPreparation journey={{ ...completed, warmupCompletedLevels: [1] }} {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
  await waitFor(() => expect(mocks.phase).toHaveBeenCalledWith({ action: "set-phase", levelId: 1, phase: "simulation", expectedJourneyVersion: 4 }));
});

it("allows only approved stage changes and keeps the current stage selected", async () => {
  const change = vi.fn();
  render(<SimulationStageTabs phase="warmup" allowed={[]} onChange={change} />);
  expect(screen.getByRole("tab", { name: /Aquecimento/ }).getAttribute("aria-selected")).toBe("true");
  await act(async () => fireEvent.click(screen.getByRole("tab", { name: /Briefing/ })));
  fireEvent.click(screen.getByRole("tab", { name: /Desafio/ }));
  expect(change).not.toHaveBeenCalled();
});

it("uses allowed stages as navigation while respecting pending work", () => {
  const change = vi.fn();
  const view = render(<SimulationStageTabs phase="briefing" allowed={["warmup"]} onChange={change} />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: /Aquecimento/ }), { button: 0, ctrlKey: false });
  expect(change).toHaveBeenCalledWith("warmup");
  change.mockClear();
  view.rerender(<SimulationStageTabs phase="briefing" allowed={["warmup"]} disabled onChange={change} />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: /Aquecimento/ }), { button: 0, ctrlKey: false });
  expect(change).not.toHaveBeenCalled();
});

const withoutCriteria = (canConfigure: boolean) => ({ market: "SaaS B2B", icpCriteria: null, canConfigure, ...companyData });

it.each([[false, 0], [true, 1]])("blocks level one without ICP criteria and links to the context only for managers (canConfigure: %s)", (canConfigure, links) => {
  const journey = buildJourney({ currentLevel: 1, phase: "simulation" });
  render(<SimulationPreparation journey={journey} {...callbacks()} companyContext={withoutCriteria(canConfigure)} />);
  expect(screen.getByRole("button", { name: "Iniciar simulação" })).toHaveProperty("disabled", true);
  expect(screen.queryAllByRole("link").filter((link) => link.getAttribute("href") === COMPANY_CONTEXT_PATH)).toHaveLength(links);
});

it("does not gate other levels on ICP criteria", () => {
  render(<SimulationPreparation journey={buildJourney({ currentLevel: 2, phase: "simulation" })} {...callbacks()} companyContext={withoutCriteria(false)} />);
  expect(screen.getByRole("button", { name: "Iniciar simulação" })).toHaveProperty("disabled", false);
});

it("introduces level one with its steps, what the company accepts, what blocks the sale and the concepts in view", () => {
  const base = callbacks();
  const props = { ...base, companyContext: { ...base.companyContext, icpCriteria: { segments: ["B2B" as const, "B2C" as const], size: null, redFlags: ["Revenda"] } } };
  const { rerender } = render(<SimulationPreparation journey={buildJourney({ currentLevel: 1, phase: "briefing" })} {...props} />);
  const briefing = within(screen.getByRole("region", { name: "Briefing do nível" }));
  expect(within(briefing.getByRole("list", { name: "Sua missão" })).getAllByRole("listitem")).toHaveLength(LEVELS[1].briefing!.steps.length);
  expect(within(briefing.getByRole("list", { name: "Quem a empresa atende" })).getAllByRole("listitem")).toHaveLength(2);
  expect(within(briefing.getByRole("list", { name: "O que impede o atendimento (red flags)" })).getAllByRole("listitem")).toHaveLength(1);
  expect(briefing.getAllByRole("term")).toHaveLength(LEVELS[1].briefing!.concepts.length);
  rerender(<SimulationPreparation journey={buildJourney({ currentLevel: 1, phase: "simulation" })} {...props} />);
  expect(screen.getByRole("button", { name: "Iniciar simulação" })).toHaveProperty("disabled", false);
});

it("says so when the manager has registered no red flags", () => {
  render(<SimulationPreparation journey={buildJourney({ currentLevel: 1, phase: "briefing" })} {...callbacks()} />);
  const briefing = within(screen.getByRole("region", { name: "Briefing do nível" }));
  expect(briefing.queryByRole("list", { name: "O que impede o atendimento (red flags)" })).toBeNull();
  expect(briefing.getByText("Nenhuma red flag cadastrada.")).toBeTruthy();
});

it.each([2, 3, 4, 5] as const)("introduces level %i with its steps, every goal of the rubric, the company context and the concepts", (levelId) => {
  render(<SimulationPreparation journey={buildJourney({ currentLevel: levelId, phase: "briefing" })} {...callbacks()} />);
  const briefing = within(screen.getByRole("region", { name: "Briefing do nível" }));
  const items = (name: string) => within(briefing.getByRole("list", { name })).getAllByRole("listitem");
  expect(items("Sua missão")).toHaveLength(LEVELS[levelId].briefing!.steps.length);
  expect(items("O que não pode faltar")).toHaveLength(PEDAGOGY_RUBRICS[levelId].criteria.length);
  const context = within(briefing.getByRole("group", { name: "Contexto da empresa" })).getAllByRole("term");
  expect(briefing.getAllByRole("term")).toHaveLength(context.length + LEVELS[levelId].briefing!.concepts.length);
  expect(briefing.queryByRole("list", { name: "Quem a empresa atende" })).toBeNull();
});

it("keeps the company context out of the level one briefing, which already shows the ICP", () => {
  render(<SimulationPreparation journey={buildJourney({ currentLevel: 1, phase: "briefing" })} {...callbacks()} />);
  expect(within(screen.getByRole("region", { name: "Briefing do nível" })).queryByRole("group", { name: "Contexto da empresa" })).toBeNull();
});

it("explains in the level one briefing why the level is blocked while the ICP is missing", () => {
  const props = { ...callbacks(), companyContext: { market: "SaaS B2B", icpCriteria: null, canConfigure: false, ...companyData } };
  render(<SimulationPreparation journey={buildJourney({ currentLevel: 1, phase: "briefing" })} {...props} />);
  const briefing = screen.getByRole("region", { name: "Briefing do nível" });
  expect(within(briefing).getByRole("alert")).toBeTruthy();
  expect(within(briefing).queryByRole("list", { name: "Quem a empresa atende" })).toBeNull();
});

it.each([[false, 1], [true, 0]] as const)("shows the level one progress only while the challenge is locked (unlocked: %s)", (unlocked, count) => {
  const journey = buildJourney({ currentLevel: 1, phase: "simulation", consecutiveSimulationWins: 1, bossFightsUnlocked: { ...buildJourney().bossFightsUnlocked, 1: unlocked } });
  render(<SimulationPreparation journey={journey} {...callbacks()} />);
  expect(screen.queryAllByRole("progressbar", { name: "Simulações para liberar o desafio" })).toHaveLength(count);
});

it("shows the wins in a row that are left after a lost challenge", () => {
  render(<SimulationPreparation journey={buildJourney({ currentLevel: 2, phase: "simulation", recoveryWinsNeeded: 1, consecutiveSimulationWins: 1 })} {...callbacks()} />);
  expect(screen.getByRole("progressbar", { name: "Simulações para liberar o desafio" }).getAttribute("aria-valuenow")).toBe("50");
});

it("shows the level two progress toward the challenge after one win", () => {
  render(<SimulationPreparation journey={buildJourney({ currentLevel: 2, phase: "simulation", consecutiveSimulationWins: 1 })} {...callbacks()} />);
  const progress = screen.getByRole("progressbar", { name: "Simulações para liberar o desafio" });
  expect(progress.getAttribute("aria-valuenow")).toBe(String(100 / SIMULATION_WINS_TO_UNLOCK[2]));
  expect(progress.getAttribute("aria-valuetext")).toContain(`1 de ${SIMULATION_WINS_TO_UNLOCK[2]}`);
});

it("tells the level two player, before the challenge, that the suggestions are over and the diagnosis is sent only once", () => {
  const notices = (levelId: 1 | 2) => {
    const journey = buildJourney({ currentLevel: levelId, phase: "boss", bossFightsUnlocked: { ...buildJourney().bossFightsUnlocked, [levelId]: true } });
    const { unmount } = render(<SimulationPreparation journey={journey} {...callbacks()} />);
    const count = within(screen.getByRole("region", { name: "Antes da conversa" })).getAllByRole("listitem").length;
    unmount();
    return count;
  };
  expect(notices(2)).toBe(notices(1) + 2);
});
