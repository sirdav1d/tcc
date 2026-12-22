import { describe, expect, it } from "vitest";
import { PEDAGOGY_CRITERION_GOALS, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { ICP_SEGMENT_LABELS } from "@/constants/tenant-config";
import { buildLevelCompanyContext, buildLevelCriteria, buildLevelOneFit } from "@/helpers/game/level-criteria";

const fullIcp = { segments: ["B2B" as const], size: { minimum: 50, label: "funcionários" }, redFlags: ["Revenda", "Sem CNPJ ativo"] };

describe("level criteria", () => {
  it("separates what the company accepts from what blocks the sale", () => {
    const fit = buildLevelOneFit(fullIcp);
    expect(fit?.accepted[0]).toBe(ICP_SEGMENT_LABELS.B2B);
    expect(fit?.accepted[1]).toMatch(/50 funcionários/);
    expect(fit?.blockers).toEqual(fullIcp.redFlags);
  });

  it("leaves out the size when the manager set no minimum and keeps empty red flags explicit", () => {
    expect(buildLevelOneFit({ segments: ["B2B", "B2C"], size: null, redFlags: [] }))
      .toEqual({ accepted: [ICP_SEGMENT_LABELS.B2B, ICP_SEGMENT_LABELS.B2C], blockers: [] });
  });

  it("has nothing to show while the manager has not defined the ICP", () => {
    expect(buildLevelOneFit(null)).toBeNull();
  });

  it.each([2, 3, 4, 5] as const)("lists one goal for each criterion of the level %i rubric, in its order", (levelId) => {
    const goals = buildLevelCriteria(levelId);
    expect(goals).toEqual(PEDAGOGY_RUBRICS[levelId].criteria.map((id) => PEDAGOGY_CRITERION_GOALS[id]));
    expect(goals.every(Boolean)).toBe(true);
  });
});

describe("level company context", () => {
  const context = { productPainPoints: ["Onboarding lento"], commonObjections: ["Preço", "Prazo de entrega"], averageTicket: 1500, decisionCriteria: ["Garantia", "Marca"] };

  it.each([
    [1, []],
    [2, ["pain-points"]],
    [3, ["objections"]],
    [4, ["average-ticket", "decision-criteria"]],
    [5, ["decision-criteria", "average-ticket"]],
  ] as const)("shows the company data that matches level %i", (levelId, ids) => {
    expect(buildLevelCompanyContext(levelId, context).map((row) => row.id)).toEqual(ids);
  });

  it("passes the manager's lists through and formats the ticket as currency", () => {
    expect(buildLevelCompanyContext(3, context)[0].value).toEqual(context.commonObjections);
    expect(buildLevelCompanyContext(4, context)[0].value).toMatch(/1\.500/);
  });

  it("leaves out data the manager did not fill in", () => {
    const empty = { productPainPoints: [], commonObjections: [], averageTicket: 0, decisionCriteria: [] };
    expect([2, 3, 4, 5].flatMap((levelId) => buildLevelCompanyContext(levelId as 2 | 3 | 4 | 5, empty))).toEqual([]);
  });
});
