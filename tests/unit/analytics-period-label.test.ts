import { afterEach, expect, it, vi } from "vitest";
import { analyticsPeriodLabel } from "@/helpers/analytics/period-label";

afterEach(() => vi.restoreAllMocks());

it.each(["17\u2009–\u200923 de out. de 2026", "17 – 23 de out. de 2026"])("normalizes locale-dependent range spacing for SSR and hydration", (label) => {
  vi.spyOn(Intl.DateTimeFormat.prototype, "formatRange").mockReturnValue(label);
  expect(analyticsPeriodLabel({ fromDate: "2026-10-17", toDateInclusive: "2026-10-23", label: "", query: "" })).toBe("17 – 23 out 2026");
});
