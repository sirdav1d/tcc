import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadLevelTwoMaterialAction } from "@/actions/level-two-material";
import { SimulationBriefing } from "@/components/simulation/simulation-briefing";
import { LEVELS } from "@/constants/levels";
import { buildLevelTwoMaterialView } from "@/helpers/game/level-two-material";
import { companyMaterial } from "./support/level-two-material";

vi.mock("@/actions/level-two-material", () => ({ loadLevelTwoMaterialAction: vi.fn(() => new Promise(() => {})) }));
const load = vi.mocked(loadLevelTwoMaterialAction);
afterEach(() => vi.clearAllMocks());

describe("simulation briefing of level two", () => {
  it("shows the company example once its material is ready", async () => {
    load.mockResolvedValue(buildLevelTwoMaterialView(companyMaterial));
    render(<SimulationBriefing level={LEVELS[2]} criteria={[]} fit={null} companyContext={[]} />);
    expect(await screen.findByText(new RegExp(companyMaterial.example.investigatingQuestion))).toBeTruthy();
    expect(screen.getByText(new RegExp(companyMaterial.example.rushedOffer))).toBeTruthy();
  });

  it("keeps the method visible while the example is still being prepared", () => {
    render(<SimulationBriefing level={LEVELS[2]} criteria={[]} fit={null} companyContext={[]} />);
    expect(screen.getByText(LEVELS[2].briefing!.steps[0].title)).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not load level two material for level one", () => {
    render(<SimulationBriefing level={LEVELS[1]} criteria={[]} fit={null} companyContext={[]} />);
    expect(load).not.toHaveBeenCalled();
  });
});
