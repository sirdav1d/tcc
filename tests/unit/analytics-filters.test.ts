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

  it.each([
    {
      name: "an initial boundary",
      input: { from: "2026-06-01", to: undefined },
      expected: {
        from: "2026-06-01T00:00:00.000Z",
        to: undefined,
        label: "Desde 2026-06-01",
        query: "from=2026-06-01",
      },
    },
    {
      name: "a final boundary",
      input: { from: ["ignored"], to: "2026-06-10" },
      expected: {
        from: undefined,
        to: "2026-06-10T23:59:59.999Z",
        label: "Ate 2026-06-10",
        query: "to=2026-06-10",
      },
    },
    {
      name: "an inverted interval without silently reordering academic evidence",
      input: { from: "2026-06-10", to: "2026-06-01" },
      expected: {
        from: "2026-06-10T00:00:00.000Z",
        to: "2026-06-01T23:59:59.999Z",
        label: "Desde 2026-06-10 - Ate 2026-06-01",
        query: "from=2026-06-10&to=2026-06-01",
      },
    },
  ])("preserves $name", ({ input, expected }) => {
    expect(parseAnalyticsDateRange(input, now)).toEqual(expected);
  });

  it("ignores invalid and non-string boundaries and uses UTC despite the local offset", () => {
    const range = parseAnalyticsDateRange(
      { period: "invalid", from: "10/06/2026", to: ["2026-06-11"] },
      new Date("2026-06-27T23:30:00-03:00")
    );

    expect(range).toEqual({
      from: "2026-06-22T00:00:00.000Z",
      to: "2026-06-28T23:59:59.999Z",
      label: "Ultimos 7 dias",
      query: "period=7d",
    });
  });
});
