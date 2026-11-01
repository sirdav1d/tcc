import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SimulatorPage from "@/app/(private)/simulador/page";
import { TooltipProvider } from "@/components/ui/tooltip";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { buildAttempt } from "./support/attempt";
import type { UserJourney } from "@/types/domain";

const mocks = vi.hoisted(() => ({
  getOrCreateUserJourney: vi.fn(),
  getTenantConfig: vi.fn(),
  getActiveAttempt: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  requirePageActor: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/simulador",
  useRouter: () => ({
    refresh: mocks.refresh,
    replace: mocks.replace,
  }),
}));

vi.mock("@/lib/auth/page-guard", () => ({
  requirePageActor: mocks.requirePageActor,
}));

vi.mock("@/lib/supabase/store", () => ({
  getOrCreateUserJourney: mocks.getOrCreateUserJourney,
  getTenantConfig: mocks.getTenantConfig,
}));

vi.mock("@/lib/supabase/simulation-store", async (original) => ({...await original<typeof import("@/lib/supabase/simulation-store")>(), getActiveAttempt: mocks.getActiveAttempt}));

const levelZeroCompletionCases: Array<{
  completedLevels: UserJourney["completedLevels"];
}> = [{ completedLevels: [] }, { completedLevels: [0] }];

describe("SDR page level zero shell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
    mocks.requirePageActor.mockResolvedValue({
      user: demoUsers[1],
      tenant: demoTenant,
      supabaseUserId: demoUsers[1].id,
      demoMode: false,
    });
    mocks.getTenantConfig.mockResolvedValue(demoTenantConfig);
    mocks.getActiveAttempt.mockResolvedValue(null);
  });

  afterEach(async () => {
    cleanup();
    // Radix restores focus on the next timer tick; finish before jsdom teardown.
    await new Promise((resolve) => setTimeout(resolve, 0));
    Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    vi.unstubAllGlobals();
  });

  it.each(levelZeroCompletionCases)(
    "renders only the level zero modal with completed levels $completedLevels",
    async ({ completedLevels }) => {
      await renderSimulatorPage({
        ...createInitialJourney(demoUsers[1].id),
        currentLevel: 0,
        phase: "briefing",
        completedLevels,
      });

      expect(
        screen.getByRole("dialog", { name: "Qual é o papel de um SDR?" })
      ).toBeTruthy();
      expect(screen.queryByRole("banner")).toBeNull();
      expect(screen.queryByRole("navigation")).toBeNull();
      expect(screen.queryByRole("button", { name: "Enviar mensagem" })).toBeNull();
    }
  );

  it.each([["sdr", false], ["admin", true]] as const)("loads the tenant config and passes the company context (role: %s)", async (role, canConfigure) => {
    mocks.requirePageActor.mockResolvedValue({ user: { ...demoUsers[1], role }, tenant: demoTenant, supabaseUserId: demoUsers[1].id, demoMode: false });
    mocks.getOrCreateUserJourney.mockResolvedValueOnce({ ...createInitialJourney(demoUsers[1].id), currentLevel: 1, phase: "briefing", completedLevels: [0] });
    const element = await SimulatorPage();
    expect(mocks.getTenantConfig).toHaveBeenCalled();
    const workspace = (element.props.children as { props: { companyContext: unknown } });
    expect(workspace.props.companyContext).toEqual({ market: demoTenantConfig.market, icpCriteria: demoTenantConfig.icpCriteria, canConfigure, productPainPoints: demoTenantConfig.productPainPoints, commonObjections: demoTenantConfig.commonObjections, averageTicket: demoTenantConfig.averageTicket, decisionCriteria: demoTenantConfig.decisionCriteria });
  });
  it("renders the arena shell from level one onward", async () => {
    await renderSimulatorPage({
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 1,
      phase: "briefing",
      completedLevels: [0],
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getByRole("tab", {name:/Simulação/})).toHaveProperty("disabled",true);
    expect(within(screen.getByRole("main")).getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole("group", { name: "Controles de administrador" })).toBeNull();
  });
  it("opens the module catalog for an admin with an initial level zero journey", async () => {
    mocks.requirePageActor.mockResolvedValue({ user: { ...demoUsers[0], role: "admin" }, tenant: demoTenant, supabaseUserId: demoUsers[0].id, demoMode: false });
    await renderSimulatorPage(createInitialJourney(demoUsers[0].id));
    expect(screen.getAllByRole("button", { name: /^Abrir módulo:/ })).toHaveLength(6);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Iniciar simulação" })).toBeNull();
  });
  it("hydrates persisted CRM and transcript without creating a session",async()=>{
    mocks.getActiveAttempt.mockResolvedValue(buildAttempt({messages:[{id:"saved",role:"user",content:"Mensagem persistida"}]}));
    await renderSimulatorPage({...createInitialJourney(demoUsers[1].id),currentLevel:4,phase:"simulation"});
    expect(screen.getByText("Mensagem persistida")).toBeTruthy();
    expect(screen.getByLabelText("Autoridade")).toHaveProperty("value",buildAttempt().crm.authority);
    expect(screen.queryByRole("button",{name:"Iniciar simulação"})).toBeNull();
  });
  it("synchronizes an active attempt before reading its possibly changed journey",async()=>{
    mocks.getActiveAttempt.mockResolvedValue(buildAttempt());
    await renderSimulatorPage({...createInitialJourney(demoUsers[1].id),currentLevel:4,phase:"simulation"});
    expect(mocks.getActiveAttempt.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.getOrCreateUserJourney.mock.invocationCallOrder[0]
    );
  });
  it("opens the recovered journey when synchronization expires the loaded attempt",async()=>{
    mocks.getActiveAttempt.mockResolvedValue(buildAttempt({levelId:5,phase:"boss",status:"game_over",clockPaused:true}));
    await renderSimulatorPage({...createInitialJourney(demoUsers[1].id),currentLevel:5,phase:"simulation",recoveryWinsNeeded:2});
    expect(screen.getByRole("button",{name:"Iniciar simulação"})).toBeTruthy();
  });

});

async function renderSimulatorPage(journey: UserJourney) {
  mocks.getOrCreateUserJourney.mockResolvedValueOnce(journey);
  render(<TooltipProvider>{await SimulatorPage()}</TooltipProvider>);
}
