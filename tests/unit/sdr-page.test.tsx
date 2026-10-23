import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SdrPage from "@/app/(private)/sdr/page";
import { TooltipProvider } from "@/components/ui/tooltip";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { buildAttempt } from "./support/attempt";
import { openSelect } from "./support/select";
import { fireEvent } from "@testing-library/react";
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
  usePathname: () => "/sdr",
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
      await renderSdrPage({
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

  it("renders the arena shell from level one onward", async () => {
    await renderSdrPage({
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 1,
      phase: "briefing",
      completedLevels: [0],
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getByRole("button", {name:"Iniciar simulação"})).toHaveProperty("disabled",true);
    expect(within(screen.getByRole("main")).getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole("group", { name: "Controles de administrador" })).toBeNull();
  });
  it("exposes all level controls for an admin even with an initial level zero journey", async () => {
    mocks.requirePageActor.mockResolvedValue({ user: { ...demoUsers[0], role: "admin" }, tenant: demoTenant, supabaseUserId: demoUsers[0].id, demoMode: false });
    await renderSdrPage(createInitialJourney(demoUsers[0].id));
    const controls = screen.getByRole("group", { name: "Controles de administrador" });
    openSelect(within(controls).getByRole("combobox", { name: "Nível" }));
    expect(await screen.findAllByRole("option")).toHaveLength(6);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.getByRole("button", { name: "Ver Nível 0" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Iniciar simulação" })).toBeNull();
  });
  it("hydrates persisted CRM and transcript without creating a session",async()=>{
    mocks.getActiveAttempt.mockResolvedValue(buildAttempt({messages:[{id:"saved",role:"user",content:"Mensagem persistida"}]}));
    await renderSdrPage({...createInitialJourney(demoUsers[1].id),currentLevel:4,phase:"simulation"});
    expect(screen.getByText("Mensagem persistida")).toBeTruthy();
    expect(screen.getByLabelText("Autoridade")).toHaveProperty("value",buildAttempt().crm.authority);
    expect(screen.queryByRole("button",{name:"Iniciar simulação"})).toBeNull();
  });
  it("synchronizes an active attempt before reading its possibly changed journey",async()=>{
    mocks.getActiveAttempt.mockResolvedValue(buildAttempt());
    await renderSdrPage({...createInitialJourney(demoUsers[1].id),currentLevel:4,phase:"simulation"});
    expect(mocks.getActiveAttempt.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.getOrCreateUserJourney.mock.invocationCallOrder[0]
    );
  });
  it("opens the recovered journey when synchronization expires the loaded attempt",async()=>{
    mocks.getActiveAttempt.mockResolvedValue(buildAttempt({levelId:5,phase:"boss",status:"game_over",patience:0,clockPaused:true}));
    await renderSdrPage({...createInitialJourney(demoUsers[1].id),currentLevel:5,phase:"simulation",recoveryWinsNeeded:2});
    expect(screen.getByRole("button",{name:"Iniciar simulação"})).toBeTruthy();
    expect(screen.queryByRole("progressbar",{name:"Paciência do lead"})).toBeNull();
  });

});

async function renderSdrPage(journey: UserJourney) {
  mocks.getOrCreateUserJourney.mockResolvedValueOnce(journey);
  render(<TooltipProvider>{await SdrPage()}</TooltipProvider>);
}
