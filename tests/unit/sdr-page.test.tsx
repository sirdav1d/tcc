import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SdrPage from "@/app/(private)/sdr/page";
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
        screen.getByRole("dialog", { name: "Boas-vindas ao treino SDR" })
      ).toBeTruthy();
      expect(screen.queryByRole("navigation", { name: "Navegação da aplicação" })).toBeNull();
      expect(screen.queryByRole("progressbar")).toBeNull();
    }
  );

  it("renders the arena shell from level one onward", async () => {
    await renderSdrPage({
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 1,
      phase: "briefing",
      completedLevels: [0],
    });

    expect(screen.getByRole("link", { name: "Página inicial" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("navigation", { name: "Navegação da aplicação" })).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("70");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

async function renderSdrPage(journey: UserJourney) {
  mocks.getOrCreateUserJourney.mockResolvedValueOnce(journey);
  render(await SdrPage());
}
