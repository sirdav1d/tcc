import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";
import { demoAnalytics } from "@/constants/demo";

vi.mock("@/lib/auth/page-guard", () => ({ requirePageActor: vi.fn().mockResolvedValue(buildAdminActor()) }));
vi.mock("@/lib/supabase/store", () => ({ getAnalyticsForActor: vi.fn().mockResolvedValue(demoAnalytics) }));
vi.mock("@/components/admin/analytics-charts", () => ({ AnalyticsCharts: () => <div role="region" aria-label="Gráficos de aprendizagem" /> }));

describe("performance page", () => {
  it("keeps the three learning summaries, filters and CSV without AI operational cards or JSON", async () => {
    const { default: DashboardPage } = await import("@/app/(private)/(shell)/dashboard/page");
    render(await DashboardPage({ searchParams: Promise.resolve({ period: "7d" }) }));

    expect(screen.getByRole("region", { name: "Gráficos de aprendizagem" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "CSV" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "JSON" })).toBeNull();
    expect(document.querySelectorAll("article")).toHaveLength(3);
    expect(screen.queryByText("Tokens de IA")).toBeNull();
    expect(screen.queryByText("Custo por sessão")).toBeNull();
    expect(screen.queryByText("TTFB p95")).toBeNull();
  });
});
