import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";
import { demoAnalytics } from "@/constants/demo";

vi.mock("@/lib/auth/page-guard", () => ({ requirePageActor: vi.fn().mockResolvedValue(buildAdminActor()) }));
vi.mock("@/lib/supabase/store", () => ({ getAnalyticsForActor: vi.fn().mockResolvedValue(demoAnalytics) }));
vi.mock("@/components/admin/analytics-charts", () => ({ AnalyticsCharts: () => <div role="region" aria-label="Gráficos de aprendizagem" /> }));

describe("performance page", () => {
  it("exposes filtered CSV evidence and accessible learning charts", async () => {
    const { default: DashboardPage } = await import("@/app/(private)/(shell)/dashboard/page");
    render(await DashboardPage({ searchParams: Promise.resolve({ period: "7d" }) }));

    expect(screen.getByRole("region", { name: "Gráficos de aprendizagem" })).toBeTruthy();
    const exportUrl = new URL(screen.getByRole("link", { name: "CSV" }).getAttribute("href")!, "https://app.test");
    expect(exportUrl.searchParams.get("format")).toBe("csv");
    expect(exportUrl.searchParams.get("from")).toBe((screen.getByLabelText("De", { exact: true }) as HTMLInputElement).value);
    expect(exportUrl.searchParams.get("to")).toBe((screen.getByLabelText("Até", { exact: true }) as HTMLInputElement).value);
    expect(screen.queryByRole("link", { name: "JSON" })).toBeNull();
  });
});
