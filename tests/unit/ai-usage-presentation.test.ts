import { describe, expect, it } from "vitest";
import {
  formatAiUsageChartDate,
  formatAiUsageCompactNumber,
  formatAiUsageCost,
  formatAiUsageDateTime,
  formatAiUsageNumber,
  formatAiUsageUsd,
} from "@/helpers/ai/usage-presentation";

describe("AI usage presentation", () => {
  it("formats usage numbers and São Paulo dates for compact profile reading", () => {
    expect(formatAiUsageNumber(12_345)).toContain("12");
    expect(formatAiUsageCompactNumber(12_345)).toMatch(/12.*mil/);
    expect(formatAiUsageCompactNumber(12_345)).not.toBe(formatAiUsageNumber(12_345));
    expect(formatAiUsageChartDate("2026-09-06")).toMatch(/06.*09/);
    expect(formatAiUsageDateTime("2026-09-06T03:30:00Z")).toMatch(/06.*09.*00:30/);
  });

  it("keeps confirmed zero cost distinct from unknown cost", () => {
    expect(formatAiUsageUsd(0)).toMatch(/0,00/);
    expect(formatAiUsageCost({ estimatedCostUsd: null, hasUnknownCosts: true })).toMatch(/confirmação/i);
    expect(formatAiUsageCost({ estimatedCostUsd: null, hasUnknownCosts: false })).not.toMatch(/0,00/);
  });
});
