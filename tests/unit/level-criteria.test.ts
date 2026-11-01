import { describe, expect, it } from "vitest";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { PEDAGOGY_CRITERION_HINTS, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { ICP_SEGMENT_LABELS } from "@/constants/tenant-config";
import { buildLevelCompanyContext, buildLevelCriteria } from "@/helpers/game/level-criteria";

const fullIcp = { segments: ["B2B" as const], size: { minimum: 50, label: "funcionários" }, redFlags: ["Revenda", "Sem CNPJ ativo"] };

describe("level criteria", () => {
  it("lists level one criteria in rubric order with the manager's ICP values", () => {
    const rows = buildLevelCriteria(1, { icpCriteria: fullIcp });
    expect(rows.map((row) => row.id)).toEqual(PEDAGOGY_RUBRICS[1].criteria);
    expect(rows[0].value).toEqual([ICP_SEGMENT_LABELS.B2B]);
    expect(rows[1].value).toContain("50");
    expect(rows[2].value).toEqual(fullIcp.redFlags);
    expect(typeof rows[3].value).toBe("string");
  });

  it("keeps size and red flags as explicit absences instead of dropping the rows", () => {
    const rows = buildLevelCriteria(1, { icpCriteria: { segments: ["B2B", "B2C"], size: null, redFlags: [] } });
    expect(rows).toHaveLength(4);
    expect(rows[0].value).toEqual([ICP_SEGMENT_LABELS.B2B, ICP_SEGMENT_LABELS.B2C]);
    expect(typeof rows[1].value).toBe("string");
    expect(typeof rows[2].value).toBe("string");
  });

  it("shows only the consumer segment for a B2C-only ICP", () => {
    expect(buildLevelCriteria(1, { icpCriteria: { segments: ["B2C"], size: null, redFlags: [] } })[0].value).toEqual([ICP_SEGMENT_LABELS.B2C]);
  });

  it("keeps every level one row filled while the ICP is not configured, with the decision unchanged", () => {
    const rows = buildLevelCriteria(1, { icpCriteria: null });
    expect(rows.map((row) => row.id)).toEqual(PEDAGOGY_RUBRICS[1].criteria);
    expect(rows.every((row) => typeof row.value === "string")).toBe(true);
    expect(rows[3].value).toBe(buildLevelCriteria(1, { icpCriteria: fullIcp })[3].value);
  });

  it.each([2, 3, 4, 5] as const)("follows the level %i rubric with its analytics labels and a hint for each criterion", (levelId) => {
    const rows = buildLevelCriteria(levelId, { icpCriteria: fullIcp });
    expect(rows.map((row) => row.id)).toEqual(PEDAGOGY_RUBRICS[levelId].criteria);
    expect(rows.map((row) => row.label)).toEqual(PEDAGOGY_RUBRICS[levelId].criteria.map((id) => ANALYTICS_GAP_LABELS[id]));
    expect(rows.map((row) => row.value)).toEqual(PEDAGOGY_RUBRICS[levelId].criteria.map((id) => PEDAGOGY_CRITERION_HINTS[id]));
    expect(rows.every((row) => typeof row.value === "string" && row.value.length > 0)).toBe(true);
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
