import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { emptyAnalytics } from "@/helpers/analytics/snapshot";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 480, 256));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("analytics chart interaction", () => {
  it("exposes all three datasets as named charts and keeps their values available by keyboard", async () => {
    render(<AnalyticsCharts analytics={{
      ...emptyAnalytics,
      progressByLevel: [{ level: "N0", completed: 12, inProgress: 3 }],
      patienceTrend: [{ day: "Hoje", average: 73 }],
      gaps: [{ label: "Qualificação", value: 42 }],
    }} />);
    const regions = screen.getAllByRole("region");
    expect(regions).toHaveLength(3);
    for (const [index, values] of [["N0", "12", "3"], ["Hoje", "73%"], ["Qualificação", "42%"]].entries()) {
      const region = regions[index];
      const chart = within(region).getByRole("application");
      expect(chart.getAttribute("aria-label")).toBeTruthy();
      fireEvent.focus(chart);
      fireEvent.keyDown(chart, { key: "ArrowRight" });
      await waitFor(() => {
        const tooltip = within(region).getByRole("status");
        for (const value of values) expect(tooltip.textContent).toContain(value);
      });
      fireEvent.keyDown(chart, { key: "Escape" });
      await waitFor(() => expect(within(region).queryByRole("status")).toBeNull());
    }
  });

  it("shows an empty state for absent datasets instead of leaving an empty interactive chart", () => {
    render(<AnalyticsCharts analytics={{ ...emptyAnalytics, progressByLevel: [], patienceTrend: [], gaps: [] }} />);
    expect(screen.getAllByRole("region")).toHaveLength(3);
    expect(screen.queryAllByRole("application")).toHaveLength(0);
    expect(screen.getAllByRole("status")).toHaveLength(3);
  });
});
