import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SdrPage from "@/app/(private)/sdr/page";
import { TooltipProvider } from "@/components/ui/tooltip";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import type { UserJourney } from "@/types/domain";

const mocks = vi.hoisted(() => ({
  getOrCreateUserJourney: vi.fn(),
  getTenantConfig: vi.fn(),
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

const levelZeroCompletionCases: Array<{
  completedLevels: UserJourney["completedLevels"];
}> = [{ completedLevels: [] }, { completedLevels: [0] }];

describe("SDR page level zero shell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    mocks.requirePageActor.mockResolvedValue({
      user: demoUsers[1],
      tenant: demoTenant,
      supabaseUserId: demoUsers[1].id,
      demoMode: false,
    });
    mocks.getTenantConfig.mockResolvedValue(demoTenantConfig);
  });

  afterEach(() => {
    cleanup();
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
      expect(document.body.textContent).not.toContain("Serious Game SDR");
      expect(document.body.textContent).not.toContain("Arena de treino SDR");
      expect(document.body.textContent).not.toContain("Lead virtual");
      expect(document.body.textContent).not.toContain("CRM simulado");
      expect(document.body.textContent).not.toContain("Nível 0: Fundamentos");
    }
  );

  it("renders the arena shell from level one onward", async () => {
    await renderSdrPage({
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 1,
      phase: "briefing",
      completedLevels: [0],
    });

    expect(document.body.textContent).toContain("Serious Game SDR");
    expect(document.body.textContent).toContain("Arena de treino SDR");
    expect(document.body.textContent).toContain("Lead virtual");
    expect(document.body.textContent).toContain("Nível 1: Triagem");
    expect(within(screen.getByRole("banner")).getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});

async function renderSdrPage(journey: UserJourney) {
  mocks.getOrCreateUserJourney.mockResolvedValueOnce(journey);
  render(<TooltipProvider>{await SdrPage()}</TooltipProvider>);
}
