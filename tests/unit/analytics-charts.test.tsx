import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";
import { TeamOverallSkeleton } from "@/components/admin/team-overall-card";
import { SELLER_SCORE_BAND_LABELS, SELLER_SCORE_SMALL_SAMPLE_LABEL } from "@/constants/sellers";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 480, 256));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const emptyTeam = { rating: null, scoredSellers: 0, totalSellers: 0, bands: { consistent: 0, developing: 0, support: 0, "small-sample": 0 } };

describe("analytics chart interaction", () => {
  it("formats numeric tooltip values for the application locale", async () => {
    render(<AnalyticsCharts weeks={[{ label: "01–07 jun", wins: 1234, losses: 0 }]} team={emptyTeam} />);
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

  it("keeps weekly values available without a graphical chart", () => {
    render(<AnalyticsCharts weeks={[{ label: "01–07 jun", wins: 14, losses: 10 }]} team={emptyTeam} />);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("cell", { name: "14" })).toBeTruthy();
    expect(within(table).getByRole("cell", { name: "10" })).toBeTruthy();
  });

  it("shows an empty state for absent evidence instead of an empty chart or score", () => {
    render(<AnalyticsCharts weeks={[]} team={emptyTeam} />);
    expect(screen.queryAllByRole("application")).toHaveLength(0);
    expect(screen.queryAllByRole("meter")).toHaveLength(0);
    expect(screen.getAllByRole("region")).toHaveLength(2);
  });
});

describe("team overall", () => {
  const team = { rating: { score: 64, band: "developing" as const }, scoredSellers: 3, totalSellers: 5, bands: { consistent: 1, developing: 1, support: 1, "small-sample": 2 } };

  it("exposes the team score as a meter with its band", () => {
    render(<AnalyticsCharts weeks={[]} team={team} />);
    const meter = within(screen.getByRole("region", { name: "Overall da equipe" })).getByRole("meter");
    expect(meter.getAttribute("aria-valuenow")).toBe("64");
    expect(meter.getAttribute("aria-valuetext")).toContain(SELLER_SCORE_BAND_LABELS.developing);
  });

  it("lists how many sellers sit in each band, small samples included", () => {
    render(<AnalyticsCharts weeks={[]} team={team} />);
    const items = within(screen.getByRole("list")).getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toHaveLength(4);
    expect(items.find((text) => text?.startsWith(SELLER_SCORE_BAND_LABELS.consistent))).toMatch(/1$/);
    expect(items.find((text) => text?.startsWith(SELLER_SCORE_SMALL_SAMPLE_LABEL))).toMatch(/2$/);
  });

  it("keeps the region but replaces the meter with an empty state while nobody has a score", () => {
    render(<AnalyticsCharts weeks={[]} team={{ ...emptyTeam, totalSellers: 2, bands: { ...emptyTeam.bands, "small-sample": 2 } }} />);
    const region = screen.getByRole("region", { name: "Overall da equipe" });
    expect(within(region).queryByRole("meter")).toBeNull();
    expect(within(region).queryByRole("list")).toBeNull();
  });
});

describe("team overall loading", () => {
  it("announces the busy card while keeping the score out of reach", () => {
    render(<TeamOverallSkeleton />);
    const region = screen.getByRole("region", { name: "Overall da equipe" });
    expect(region.getAttribute("aria-busy")).toBe("true");
    expect(within(region).getByRole("status")).toBeTruthy();
    expect(within(region).queryByRole("meter")).toBeNull();
  });
});
