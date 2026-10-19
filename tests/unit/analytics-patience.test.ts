import { describe, expect, it } from "vitest";
import { buildPatienceTrend } from "@/helpers/analytics/patience";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
describe("patience calendar samples", () => {
  it("uses the full historical month with null gaps and local midnight attribution", () => {
    const range = parseAnalyticsDateRange({ from: "2024-01-01", to: "2024-01-31" }, new Date("2026-01-01Z"));
    const samples = [{ completedAt: "2024-01-02T02:59:59Z", patienceCurrent: 40 }, { completedAt: "2024-01-02T03:00:00Z", patienceCurrent: 80 }];
    const trend = buildPatienceTrend(samples, range);
    expect(trend).toHaveLength(31);
    expect(trend.slice(0, 3)).toEqual([{ day: "2024-01-01", average: 40, samples: 1 }, { day: "2024-01-02", average: 80, samples: 1 }, { day: "2024-01-03", average: null, samples: 0 }]);
  });
  it("averages actual samples and ignores samples outside the exclusive end", () => {
    const range = parseAnalyticsDateRange({ from: "2024-02-29", to: "2024-02-29" }, new Date("2026-01-01Z"));
    expect(buildPatienceTrend([{ completedAt: "2024-02-29T04:00:00Z", patienceCurrent: 30 }, { completedAt: "2024-02-29T06:00:00Z", patienceCurrent: 70 }, { completedAt: "2024-03-01T03:00:00Z", patienceCurrent: 0 }], range)).toEqual([{ day: "2024-02-29", average: 50, samples: 2 }]);
  });
  it("derives civil boundaries from UTC instants and ignores unfinished sessions", () => {
    expect(buildPatienceTrend([
      { completedAt: null, patienceCurrent: 1 },
      { completedAt: "2024-01-02T02:59:59Z", patienceCurrent: 60 },
    ], {
      from: "2024-01-01T03:00:00.000Z",
      toExclusive: "2024-01-03T03:00:00.000Z",
      label: "interval",
      query: "from=2024-01-01&to=2024-01-02",
    })).toEqual([
      { day: "2024-01-01", average: 60, samples: 1 },
      { day: "2024-01-02", average: null, samples: 0 },
    ]);
  });
  it("uses the earliest observed day when no boundaries exist and handles no evidence", () => {
    const unbounded = { label: "all", query: "" };
    expect(buildPatienceTrend([
      { completedAt: "2024-03-02T12:00:00Z", patienceCurrent: 80 },
      { completedAt: "2024-03-01T12:00:00Z", patienceCurrent: 40 },
    ], unbounded)).toEqual([
      { day: "2024-03-01", average: 40, samples: 1 },
    ]);
    expect(buildPatienceTrend([], unbounded)).toEqual([]);
  });
});
