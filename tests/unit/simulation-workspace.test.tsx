import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import type { UserJourney } from "@/types/domain";

const journey: UserJourney = {
  id: "journey-1",
  userId: "user-1",
  currentLevel: 1,
  phase: "simulation",
  bossFightsUnlocked: {
    0: false,
    1: true,
    2: false,
    3: false,
    4: false,
    5: false,
  },
  recoveryWinsNeeded: 0,
  consecutiveSimulationWins: 0,
  completedLevels: [0],
};

describe("SimulationWorkspace journey controls", () => {
  it("shows the current level and phase as read-only state for SDR players", () => {
    render(<SimulationWorkspace initialJourney={journey} />);

    expect(screen.queryByRole("combobox", { name: "Nível" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Fase" })).toBeNull();
    expect(screen.getAllByText("Nível 1: Triagem").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Simulação").length).toBeGreaterThan(0);
  });

  it("keeps level and phase selectors available for admins", () => {
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);

    expect(screen.getByRole("combobox", { name: "Nível" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Fase" })).toBeTruthy();
  });

  it("does not expose level zero inside the simulation arena selector", () => {
    render(<SimulationWorkspace initialJourney={journey} userRole="admin" />);

    const levelSelect = screen.getByRole("combobox", { name: "Nível" });

    expect(
      within(levelSelect).queryByRole("option", {
        name: "Nível 0: Fundamentos",
      })
    ).toBeNull();
    expect(
      within(levelSelect).getByRole("option", {
        name: "Nível 1: Triagem",
      })
    ).toBeTruthy();
  });
});
