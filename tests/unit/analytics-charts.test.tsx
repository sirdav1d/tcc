import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 480, 256));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("analytics chart interaction", () => {
  it("formats numeric tooltip values for the application locale", async () => {
    render(<AnalyticsCharts weeks={[{ label: "01–07 jun", wins: 1234, losses: 0 }]} gaps={[]} />);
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

  it("keeps weekly values and assessment denominators available without a graphical chart", () => {
    render(<AnalyticsCharts weeks={[{ label: "01–07 jun", wins: 14, losses: 10 }]}
      gaps={[{ code: "n5.handoff-complete", label: "Handoff", value: 50, numerator: 1, denominator: 2 }]} />);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("cell", { name: "14" })).toBeTruthy();
    expect(within(table).getByRole("cell", { name: "10" })).toBeTruthy();
    const progress = screen.getByRole("progressbar", { name: "Handoff" });
    expect(progress.getAttribute("aria-valuenow")).toBe("50");
    expect(progress.getAttribute("aria-valuetext")).toContain("1 de 2");
  });

  it("shows an empty state for absent evidence instead of an empty interactive chart", () => {
    render(<AnalyticsCharts weeks={[]} gaps={[]} />);
    expect(screen.queryAllByRole("application")).toHaveLength(0);
    expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
    expect(screen.getAllByRole("region")).toHaveLength(2);
  });

  it("preserves measured zero gaps and excludes criteria with no assessed attempts", () => {
    render(<AnalyticsCharts weeks={[]} gaps={[{ label: "Sem falhas", value: 0, numerator: 0, denominator: 2 }, { label: "Sem amostra", value: 0, numerator: 0, denominator: 0 }]} />);
    expect(screen.getByRole("progressbar", { name: "Sem falhas" }).getAttribute("aria-valuenow")).toBe("0");
    expect(screen.queryByRole("progressbar", { name: "Sem amostra" })).toBeNull();
  });
});
