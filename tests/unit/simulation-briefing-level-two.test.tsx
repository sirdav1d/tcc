import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadLevelTwoMaterialAction } from "@/actions/level-two-material";
import { SimulationBriefing } from "@/components/simulation/simulation-briefing";
import { LEVELS } from "@/constants/levels";

vi.mock("@/actions/level-two-material", () => ({ loadLevelTwoMaterialAction: vi.fn(() => new Promise(() => {})) }));
const load = vi.mocked(loadLevelTwoMaterialAction);
afterEach(() => vi.clearAllMocks());

describe("simulation briefing of the levels with company material", () => {
  it.each([2, 3] as const)("prepares the warmup of level %i while the seller reads, without a notice in the way", (levelId) => {
    render(<SimulationBriefing level={LEVELS[levelId]} criteria={[]} fit={null} companyContext={[]} />);
    expect(load).toHaveBeenCalledExactlyOnceWith(levelId);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not load company material for level one", () => {
    render(<SimulationBriefing level={LEVELS[1]} criteria={[]} fit={null} companyContext={[]} />);
    expect(load).not.toHaveBeenCalled();
  });
});
