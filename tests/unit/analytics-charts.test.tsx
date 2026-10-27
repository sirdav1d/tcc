import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";
import { sellerStage } from "@/helpers/sellers";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 480, 256));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("analytics chart interaction", () => {
  it("formats numeric tooltip values for the application locale", async () => {
    render(<AnalyticsCharts weeks={[{ label: "01–07 jun", wins: 1234, losses: 0 }]} journey={[]} />);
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

  it("keeps weekly values and each level's share of the team available without a graphical chart", () => {
    render(<AnalyticsCharts weeks={[{ label: "01–07 jun", wins: 14, losses: 10 }]}
      journey={[{ level: 0, sellers: 1 }, { level: 1, sellers: 3 }]} />);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("cell", { name: "14" })).toBeTruthy();
    expect(within(table).getByRole("cell", { name: "10" })).toBeTruthy();
    const progress = screen.getByRole("progressbar", { name: sellerStage(1) });
    expect(progress.getAttribute("aria-valuenow")).toBe("75");
    expect(progress.getAttribute("aria-valuetext")).toContain("3 de 4");
  });

  it("shows an empty state for absent evidence instead of an empty interactive chart", () => {
    render(<AnalyticsCharts weeks={[]} journey={[]} />);
    expect(screen.queryAllByRole("application")).toHaveLength(0);
    expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
    expect(screen.getAllByRole("region")).toHaveLength(2);
  });

  it("leaves the foundations level out while measuring the other levels against the whole team", () => {
    render(<AnalyticsCharts weeks={[]} journey={[{ level: 0, sellers: 1 }, { level: 1, sellers: 3 }]} />);
    expect(screen.queryByRole("progressbar", { name: sellerStage(0) })).toBeNull();
    expect(screen.getByRole("progressbar", { name: sellerStage(1) }).getAttribute("aria-valuetext")).toContain("3 de 4");
  });

  it("keeps journey levels without sellers visible at zero", () => {
    render(<AnalyticsCharts weeks={[]} journey={[{ level: 0, sellers: 2 }, { level: 1, sellers: 0 }]} />);
    expect(screen.getByRole("progressbar", { name: sellerStage(1) }).getAttribute("aria-valuenow")).toBe("0");
  });
});
