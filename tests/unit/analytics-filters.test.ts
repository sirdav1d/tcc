import { describe, expect, it } from "vitest";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
describe("analytics calendar ranges", () => {
  const now = new Date("2026-06-28T02:30:00Z");
  it.each([["7d", "2026-06-21"], ["30d", "2026-05-29"], ["90d", "2026-03-30"]])("normalizes %s in Sao Paulo", (period, from) => {
    expect(parseAnalyticsDateRange({ period }, now)).toMatchObject({ from: `${from}T03:00:00.000Z`, toExclusive: "2026-06-28T03:00:00.000Z" });
  });
  it("supports leap years and exclusive next-day boundaries", () => {
    expect(parseAnalyticsDateRange({ from: "2024-02-01", to: "2024-02-29" }, now)).toMatchObject({ from: "2024-02-01T03:00:00.000Z", toExclusive: "2024-03-01T03:00:00.000Z" });
  });
  it("uses the historical IANA offset", () => {
    expect(parseAnalyticsDateRange({ from: "2018-01-01", to: "2018-01-31" }, now).from).toBe("2018-01-01T02:00:00.000Z");
  });
  it("starts on the first existing local instant at the DST boundary", () => {
    expect(parseAnalyticsDateRange({ from: "2018-11-04", to: "2018-11-04" }, now)).toMatchObject({ from: "2018-11-04T03:00:00.000Z", toExclusive: "2018-11-05T02:00:00.000Z" });
  });
  it("ends from-only intervals today and leaves to-only start for tenant history normalization", () => {
    expect(parseAnalyticsDateRange({ from: "2026-01-01" }, now).toExclusive).toBe("2026-06-28T03:00:00.000Z");
    expect(parseAnalyticsDateRange({ to: "2026-01-31" }, now)).toMatchObject({ from: undefined, toExclusive: "2026-02-01T03:00:00.000Z" });
  });
  it.each([{ from: "2026-02-31" }, { from: "bad" }, { from: "2026-06-10", to: "2026-06-01" }, { period: "invalid" }, { from: ["2026-01-01", "2026-02-01"] }, { period: "7d", from: "2026-01-01" }])("rejects invalid or ambiguous input %j", (input) => {
    expect(() => parseAnalyticsDateRange(input, now)).toThrow();
  });
});
