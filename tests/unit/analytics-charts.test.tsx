import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { emptyAnalytics } from "@/helpers/analytics/snapshot";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 480, 256));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("analytics chart interaction", () => {
  it("formats numeric tooltip values for the application locale", async () => {
    render(<AnalyticsCharts analytics={{ ...emptyAnalytics, progressByLevel: [{ level: "N1", completed: 1234, inProgress: 0 }] }} />);
    const chart = screen.getByRole("application");
    fireEvent.focus(chart); fireEvent.keyDown(chart, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getAllByRole("status").some(status => status.textContent?.includes("1.234"))).toBe(true));
  });
  it("honors consumer tooltip formatting and hides an inactive tooltip", () => {
    const payload = [{ graphicalItemId: "completed-bar", name: "completed", value: 12, dataKey: "completed", payload: { completed: 12 } }];
    const { rerender } = render(<ChartContainer config={{ completed: { label: "Concluídos" } }}>
      <ChartTooltipContent active payload={payload} formatter={(value) => <output aria-label="Valor formatado">{Number(value) * 2}</output>} />
    </ChartContainer>);
    expect(screen.getByLabelText("Valor formatado").textContent).toBe("24");
    rerender(<ChartContainer config={{ completed: { label: "Concluídos" } }}><ChartTooltipContent active={false} payload={payload} /></ChartContainer>);
    expect(screen.queryByLabelText("Valor formatado")).toBeNull();
  });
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

it("exposes real calendar samples and missing values in an accessible data table", () => {
  render(<AnalyticsCharts analytics={{ ...emptyAnalytics,
    patienceTrend: [{ day: "2024-01-01", average: 70, samples: 2 }, { day: "2024-01-02", average: null, samples: 0 }],
    gaps: [{ code: "n5.handoff-complete", label: "Handoff", value: 50, numerator: 1, denominator: 2 }],
  }} />);
  const tables = screen.getAllByRole("table");
  expect(tables).toHaveLength(2);
  expect(within(tables[0]).getByRole("cell", { name: "2024-01-02" })).toBeTruthy();
  expect(within(tables[0]).getByRole("cell", { name: "70%" })).toBeTruthy();
  expect(within(tables[1]).getByRole("cell", { name: "1 / 2" })).toBeTruthy();
});
