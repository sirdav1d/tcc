import { fireEvent, render, screen } from "@testing-library/react";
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

  it("navigates to the SDR arena after level zero is completed", async () => {
    const { LevelZeroModalExperience } = await import(
      "@/components/simulation/level-zero-modal-experience"
    );

    render(<LevelZeroModalExperience />);

    fireEvent.click(screen.getByRole("button", { name: "concluir nivel zero" }));

    expect(replaceMock).toHaveBeenCalledWith("/simulador?completedLevelZero=1");
    expect(refreshMock).toHaveBeenCalled();
  });
});
