import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialJourney } from "@/helpers/game/pedagogy";

const { refreshMock, replaceMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  replaceMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
    replace: replaceMock,
  }),
}));

vi.mock("@/components/layout/app-shell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/simulation/simulation-workspace", () => ({ SimulationWorkspace: () => <section aria-label="arena" /> }));

vi.mock("@/components/simulation/level-zero-workspace", () => ({
  LevelZeroWorkspace: ({
    onComplete,
  }: {
    onComplete: (journey: ReturnType<typeof createInitialJourney>) => void;
  }) => (
    <button
      onClick={() =>
        onComplete({
          ...createInitialJourney("user-1"),
          currentLevel: 1,
          completedLevels: [0],
        })
      }
      type="button"
    >
      concluir nivel zero
    </button>
  ),
}));

describe("LevelZeroModalExperience", () => {
  afterEach(() => {
    sessionStorage.clear();
    refreshMock.mockClear();
    replaceMock.mockClear();
  });

  it("opens the demo arena after completion and restores it on remount", async () => {
    const { LevelZeroModalExperience } = await import("@/components/simulation/level-zero-modal-experience");
    const first = render(<LevelZeroModalExperience demoMode />);
    fireEvent.click(screen.getByRole("button", { name: "concluir nivel zero" }));
    await screen.findByRole("region", { name: "arena" });
    expect(refreshMock).not.toHaveBeenCalled();
    first.unmount();
    render(<LevelZeroModalExperience demoMode />);
    await waitFor(() => expect(screen.getByRole("region", { name: "arena" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "concluir nivel zero" })).toBeNull();
  });

  it("navigates to the SDR arena after level zero is completed", async () => {
    const { LevelZeroModalExperience } = await import(
      "@/components/simulation/level-zero-modal-experience"
    );

    render(<LevelZeroModalExperience salesFramework="SPIN Selling" />);

    fireEvent.click(screen.getByRole("button", { name: "concluir nivel zero" }));

    expect(replaceMock).toHaveBeenCalledWith("/sdr?completedLevelZero=1");
    expect(refreshMock).toHaveBeenCalled();
  });
});
