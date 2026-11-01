import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnalyticsPeriodFilter } from "@/components/admin/analytics-period-filter";
import { BrandLoader } from "@/components/brand/brand-loader";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const range = parseAnalyticsDateRange({ from: "2026-06-01", to: "2026-06-14" });
const openFilter = () => fireEvent.click(screen.getByRole("button", { name: "Selecionar período dos indicadores" }));

afterEach(() => { push.mockClear(); });

describe("analytics period filter", () => {
  it("closes as soon as a preset is chosen and navigates to it", async () => {
    render(<AnalyticsPeriodFilter range={range} basePath="/dashboard" />);
    openFilter();
    fireEvent.click(screen.getByRole("link", { name: "Últimos 30 dias" }));
    expect(push).toHaveBeenCalledWith("/dashboard?period=30d");
    await waitFor(() => expect(screen.queryByRole("link", { name: "Últimos 30 dias" })).toBeNull());
  });

  it("leaves modified clicks to the browser so a preset can open in a new tab", () => {
    render(<AnalyticsPeriodFilter range={range} basePath="/dashboard" />);
    openFilter();
    fireEvent.click(screen.getByRole("link", { name: "Últimos 30 dias" }), { ctrlKey: true });
    expect(push).not.toHaveBeenCalled();
  });

  it("closes on a custom range and navigates with the submitted dates", async () => {
    render(<AnalyticsPeriodFilter range={range} basePath="/vendedores" />);
    openFilter();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar período" }));
    expect(push).toHaveBeenCalledWith("/vendedores?from=2026-06-01&to=2026-06-14");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Aplicar período" })).toBeNull());
  });
});

describe("brand loader", () => {
  it("announces the loading state to assistive technology", () => {
    render(<BrandLoader label="Atualizando indicadores" />);
    expect(screen.getByRole("status", { name: "Atualizando indicadores" })).toBeTruthy();
  });
});
