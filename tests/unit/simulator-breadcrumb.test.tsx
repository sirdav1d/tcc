import type { CompanyContextSummary } from "@/types/domain";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ManagerShell } from "@/components/layout/manager-shell";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
// Preload the next/dynamic chunk so review assertions do not wait on its cold import.
import "@/components/simulation/level-zero-workspace";
import { TooltipProvider } from "@/components/ui/tooltip";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { selectSimulationAction } from "./support/simulation-ui";
import type { ReactNode } from "react";
import type { GameLevelId } from "@/types/domain";

const companyContext: CompanyContextSummary = { market: "SaaS B2B", icpCriteria: { segments: ["B2B"], size: null, redFlags: [] }, canConfigure: false, productPainPoints: [], commonObjections: [], averageTicket: 0, decisionCriteria: [] };

const { phase } = vi.hoisted(() => ({ phase: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/simulador", useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/actions/auth", () => ({ signOutAction: vi.fn() }));
vi.mock("@/actions/game", () => ({ setPhaseAction: phase, completeLevelZeroAction: vi.fn() }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: vi.fn() }));

beforeEach(() => {
  phase.mockReset();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});

function ManagerFrame({ children }: { children: ReactNode }) {
  return <TooltipProvider><ManagerShell userName="Gestor" setup={{ contextConfigured: true, sellersRegistered: true }}>{children}</ManagerShell></TooltipProvider>;
}

function renderSimulator(level: GameLevelId, active = false) {
  const journey = buildJourney({ currentLevel: level, phase: active ? "simulation" : "briefing", version: 4 });
  return render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={active ? buildAttempt({ levelId: level }) : null} canTestAllLevels />, { wrapper: ManagerFrame });
}

it.each([
  [0, "Fundamentos"], [1, "A Qualificação"], [2, "O Diagnóstico"], [3, "A Negociação"], [4, "A Oportunidade"], [5, "O Fechamento"],
] as const)("identifies selected level %i in the breadcrumb and returns to the catalog", async (level, name) => {
  renderSimulator(level);
  const breadcrumb = within(screen.getByRole("navigation", { name: "breadcrumb" }));
  expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe("Simulador");
  fireEvent.click(screen.getByRole("button", { name: `Abrir módulo: ${name}` }));
  await waitFor(() => expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe(`Nível ${level}`));
  expect(screen.queryByRole("combobox")).toBeNull();
  fireEvent.click(breadcrumb.getByRole("link", { name: "Simulador" }));
  await waitFor(() => expect(screen.getAllByRole("button", { name: /^Abrir módulo:/ })).toHaveLength(6));
  expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe("Simulador");
  expect(phase).not.toHaveBeenCalled();
});

it("preserves active conversation and CRM drafts when returning through the breadcrumb", async () => {
  renderSimulator(4, true);
  fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
  const message = screen.getByLabelText("Mensagem ao lead");
  fireEvent.change(message, { target: { value: "Pergunta em elaboração" } });
  fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Informação confirmada" } });
  const breadcrumb = within(screen.getByRole("navigation", { name: "breadcrumb" }));
  fireEvent.click(breadcrumb.getByRole("link", { name: "Simulador" }));
  fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
  expect(screen.getByLabelText("Mensagem ao lead")).toBe(message);
  expect(message).toHaveProperty("value", "Pergunta em elaboração");
  expect(screen.getByLabelText("Dor")).toHaveProperty("value", "Informação confirmada");
  expect(phase).not.toHaveBeenCalled();
});

it("keeps the active level in the breadcrumb while foundations overlay the conversation", async () => {
  renderSimulator(4, true);
  fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
  const breadcrumbElement = screen.getByRole("navigation", { name: "breadcrumb" });
  await selectSimulationAction("Revisar fundamentos");
  await screen.findByRole("dialog", { name: "Fundamentos" });
  expect(breadcrumbElement.textContent).toContain("Nível 4");
  fireEvent.keyDown(screen.getByRole("dialog", { name: "Fundamentos" }), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Fundamentos" })).toBeNull());
  const breadcrumb = within(screen.getByRole("navigation", { name: "breadcrumb" }));
  await waitFor(() => expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe("Nível 4"));
  expect(screen.getByLabelText("Mensagem ao lead")).toBeTruthy();
});

it("keeps the completed attempt level until its result is acknowledged", async () => {
  render(<SimulationWorkspace companyContext={companyContext} initialJourney={buildJourney({ currentLevel: 3, phase: "briefing", completedLevels: [0, 1, 2] })}
    initialAttempt={buildAttempt({ levelId: 2, phase: "boss", status: "completed" })} canTestAllLevels />, { wrapper: ManagerFrame });
  fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Diagnóstico" }));
  const breadcrumb = within(screen.getByRole("navigation", { name: "breadcrumb" }));
  await waitFor(() => expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe("Nível 2"));
  fireEvent.click(screen.getByRole("button", { name: "Ir para o Nível 3" }));
  await waitFor(() => expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe("Nível 3"));
});

it("clears the module breadcrumb when the workspace unmounts", async () => {
  const view = renderSimulator(2);
  fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Diagnóstico" }));
  const breadcrumb = within(screen.getByRole("navigation", { name: "breadcrumb" }));
  await waitFor(() => expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe("Nível 2"));
  view.rerender(<main>Outra página</main>);
  await waitFor(() => expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe("Simulador"));
});

it("restores focus to foundations after returning from its breadcrumb after another module", async () => {
  renderSimulator(2);
  fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Diagnóstico" }));
  const breadcrumb = within(screen.getByRole("navigation", { name: "breadcrumb" }));
  await waitFor(() => expect(breadcrumb.getByRole("link", { current: "page" }).textContent).toBe("Nível 2"));
  fireEvent.click(breadcrumb.getByRole("link", { name: "Simulador" }));
  const foundations = screen.getByRole("button", { name: "Abrir módulo: Fundamentos" });
  fireEvent.click(foundations);
  await screen.findByRole("button", { name: "Sair da revisão" });
  fireEvent.click(breadcrumb.getByRole("link", { name: "Simulador" }));
  await waitFor(() => expect(document.activeElement).toBe(foundations));
});
