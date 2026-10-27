import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";
import { demoAnalytics } from "@/constants/demo";
import { demoTenantConfig } from "@/constants/demo";
import DashboardPage from "@/app/(private)/(shell)/dashboard/page";

const { overview, hasSellers, createSeller, refresh } = vi.hoisted(() => ({ overview: vi.fn(), hasSellers: vi.fn(), createSeller: vi.fn(), refresh: vi.fn() }));

vi.mock("@/lib/auth/page-guard", () => ({ requirePageActor: vi.fn().mockResolvedValue(buildAdminActor()) }));
vi.mock("@/lib/supabase/store", () => ({ getAnalyticsForActor: vi.fn().mockResolvedValue(demoAnalytics) }));
vi.mock("@/lib/supabase/overview-store", () => ({ getOverviewForActor: overview }));
vi.mock("@/lib/supabase/read-store", () => ({ getTenantConfig: vi.fn().mockResolvedValue(demoTenantConfig) }));
vi.mock("@/lib/supabase/sellers-read-store", () => ({ hasRegisteredSellers: hasSellers }));
vi.mock("@/actions/sellers", () => ({ createSellerAction: createSeller, updateSellerAction: vi.fn(), removeSellerAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeEach(() => {
  vi.clearAllMocks();
  hasSellers.mockResolvedValue(true);
  overview.mockResolvedValue({ evaluatedAttempts: 0, wins: 0, winRate: null, averageMessagesToComplete: null, averageActiveMsToComplete: null, weeklyTraining: [], sellers: [], journeyProgress: [] });
});

describe("performance page", () => {
  it("exposes filtered CSV evidence and accessible learning charts", async () => {
    render(await DashboardPage({ searchParams: Promise.resolve({ period: "7d" }) }));

    const exportUrl = new URL(screen.getByRole("link", { name: /CSV/ }).getAttribute("href")!, "https://app.test");
    fireEvent.click(screen.getByRole("button", { name: /Selecionar período/ }));
    const form = screen.getByRole("button", { name: "Aplicar período" }).closest("form")!;
    const filter = new FormData(form);
    expect(exportUrl.searchParams.get("format")).toBe("csv");
    expect(exportUrl.searchParams.get("from")).toBe(filter.get("from"));
    expect(exportUrl.searchParams.get("to")).toBe(filter.get("to"));
    expect(screen.queryByRole("link", { name: "JSON" })).toBeNull();
  });

  it("shows the average messages to complete as the team indicator, or a dash without won attempts", async () => {
    overview.mockResolvedValueOnce({ evaluatedAttempts: 9, wins: 6, winRate: 67, averageMessagesToComplete: 7, averageActiveMsToComplete: 300000, weeklyTraining: [], sellers: [], journeyProgress: [] });
    const { unmount } = render(await DashboardPage({ searchParams: Promise.resolve({}) }));
    expect(within(screen.getByRole("region", { name: "Indicadores da equipe" })).getByText("7")).toBeTruthy();
    unmount();
    overview.mockResolvedValueOnce({ evaluatedAttempts: 3, wins: 0, winRate: 0, averageMessagesToComplete: null, averageActiveMsToComplete: null, weeklyTraining: [], sellers: [], journeyProgress: [] });
    render(await DashboardPage({ searchParams: Promise.resolve({}) }));
    expect(within(screen.getByRole("region", { name: "Indicadores da equipe" })).getAllByText("—")).toHaveLength(1);
  });

  it("shows configuration guidance without fabricated metrics for a new company", async () => {
    hasSellers.mockResolvedValueOnce(false);
    const { getTenantConfig } = await import("@/lib/supabase/read-store");
    const { getAnalyticsForActor } = await import("@/lib/supabase/store");
    const { emptyAnalytics } = await import("./support/analytics");
    vi.mocked(getTenantConfig).mockResolvedValueOnce({ ...demoTenantConfig, idealCustomerProfile: "Complete o onboarding" });
    vi.mocked(getAnalyticsForActor).mockResolvedValueOnce(emptyAnalytics);
    render(await DashboardPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("link", { name: /Configurar contexto/ }).getAttribute("href")).toBe("/contexto-da-empresa");
    expect(screen.queryByRole("link", { name: /CSV/ })).toBeNull();
  });

  it("advances a configured company to seller registration without fabricated metrics", async () => {
    hasSellers.mockResolvedValueOnce(false);
    const { getAnalyticsForActor } = await import("@/lib/supabase/store");
    const { emptyAnalytics } = await import("./support/analytics");
    vi.mocked(getAnalyticsForActor).mockResolvedValueOnce(emptyAnalytics);
    render(await DashboardPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("button", { name: "Cadastrar vendedor" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Configurar contexto/ })).toBeNull();
    expect(screen.queryByRole("region", { name: "Indicadores da equipe" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Selecionar período/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /CSV/ })).toBeNull();
  });

  it("registers a seller directly from home and skips analytics for an empty roster", async () => {
    hasSellers.mockResolvedValueOnce(false);
    createSeller.mockResolvedValueOnce({ ok: false, error: "Não foi possível cadastrar." });
    const { getAnalyticsForActor } = await import("@/lib/supabase/store");
    render(await DashboardPage({ searchParams: Promise.resolve({}) }));
    expect(overview).not.toHaveBeenCalled();
    expect(getAnalyticsForActor).not.toHaveBeenCalled();
    const trigger = screen.getByRole("button", { name: "Cadastrar vendedor" });
    fireEvent.click(trigger);
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Nome completo"), { target: { value: "Mariana Souza" } });
    fireEvent.change(dialog.getByLabelText("E-mail"), { target: { value: "mariana@example.test" } });
    fireEvent.submit(dialog.getByRole("form"));
    await dialog.findByRole("alert");
    expect(createSeller).toHaveBeenCalledWith({ fullName: "Mariana Souza", email: "mariana@example.test" });
    const cancel = dialog.getByRole("button", { name: "Cancelar" }) as HTMLButtonElement;
    await waitFor(() => expect(cancel.disabled).toBe(false));
    fireEvent.click(cancel);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps the period filter available for an existing team without training in the selected range", async () => {
    hasSellers.mockResolvedValueOnce(true);
    const { getAnalyticsForActor } = await import("@/lib/supabase/store");
    const { emptyAnalytics } = await import("./support/analytics");
    vi.mocked(getAnalyticsForActor).mockResolvedValueOnce(emptyAnalytics);
    overview.mockResolvedValueOnce({ evaluatedAttempts: 0, wins: 0, winRate: null, averageMessagesToComplete: null, averageActiveMsToComplete: null, weeklyTraining: [], journeyProgress: [], sellers: [{ id: "seller-existing", name: "Vendedora", currentLevel: 1, attempts: 0, averageMessages: null, averageActiveMs: null, winRate: null, lastTrainingAt: null }] });
    render(await DashboardPage({ searchParams: Promise.resolve({ from: "2026-06-01", to: "2026-06-28" }) }));
    expect(screen.getByRole("button", { name: /Selecionar período/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /CSV/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Configurar contexto/ })).toBeNull();
  });

  it("allows selecting a historical range entirely before the currently displayed dates", async () => {
    render(await DashboardPage({ searchParams: Promise.resolve({ from: "2026-10-16", to: "2026-10-22" }) }));
    fireEvent.click(screen.getByRole("button", { name: /Selecionar período/ }));
    fireEvent.click(screen.getByRole("button", { name: "De" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Mês" }), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: /, 1 de junho de 2026$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Até" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Mês" }), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: /28.*junho.*2026/ }));
    const form = screen.getByRole("button", { name: "Aplicar período" }).closest("form")!;
    expect(form.checkValidity()).toBe(true);
    expect(new FormData(form).get("from")).toBe("2026-06-01");
    expect(new FormData(form).get("to")).toBe("2026-06-28");
  });

  it("allows clearing the optional start date while preserving the required end date", async () => {
    render(await DashboardPage({ searchParams: Promise.resolve({ from: "2026-10-16", to: "2026-10-22" }) }));
    fireEvent.click(screen.getByRole("button", { name: /Selecionar período/ }));
    fireEvent.click(screen.getByRole("button", { name: "De" }));
    fireEvent.click(screen.getByRole("button", { name: /, 16 de outubro de 2026, selecionado$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Até" }));
    fireEvent.click(screen.getByRole("button", { name: /, 22 de outubro de 2026, selecionado$/ }));
    const form = screen.getByRole("button", { name: "Aplicar período" }).closest("form")!;
    expect(new FormData(form).get("from")).toBe("");
    expect(new FormData(form).get("to")).toBe("2026-10-22");
  });
});
