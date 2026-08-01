import { describe, expect, it } from "vitest";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";

describe("analytics date filters", () => {
  const now = new Date("2026-06-27T15:30:00.000Z");

  it("defaults to the last 7 UTC days", () => {
    const range = parseAnalyticsDateRange(new URLSearchParams(), now);

    expect(range.label).toBe("Ultimos 7 dias");
    expect(range.from).toBe("2026-06-21T00:00:00.000Z");
    expect(range.to).toBe("2026-06-27T23:59:59.999Z");
    expect(range.query).toBe("period=7d");
  });

  it("supports fixed presets", () => {
    const range = parseAnalyticsDateRange(new URLSearchParams("period=30d"), now);

    expect(range.label).toBe("Ultimos 30 dias");
    expect(range.from).toBe("2026-05-29T00:00:00.000Z");
    expect(range.to).toBe("2026-06-27T23:59:59.999Z");
    expect(range.query).toBe("from=2026-05-29&to=2026-06-27");
  });

  it("normalizes manual date boundaries", () => {
    const range = parseAnalyticsDateRange(
      new URLSearchParams("from=2026-06-01&to=2026-06-10"),
      now
    );

    expect(range.label).toBe("Desde 2026-06-01 - Ate 2026-06-10");
    expect(range.from).toBe("2026-06-01T00:00:00.000Z");
    expect(range.to).toBe("2026-06-10T23:59:59.999Z");
    expect(range.query).toBe("from=2026-06-01&to=2026-06-10");
  });
});
