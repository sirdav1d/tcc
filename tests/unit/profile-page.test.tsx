import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";
import type { PersonalAiUsageReport } from "@/types/ai-usage";

const { getPersonalAiUsageReport } = vi.hoisted(() => ({
  getPersonalAiUsageReport: vi.fn(),
}));

vi.mock("@/lib/auth/page-guard", () => ({
  requirePageActor: vi.fn().mockResolvedValue(buildAdminActor()),
}));
vi.mock("@/lib/supabase/ai-usage-report", () => ({ getPersonalAiUsageReport }));

const report: PersonalAiUsageReport = {
  period: {
    start: "2026-09-01T03:00:00Z",
    end: "2026-10-01T03:00:00Z",
    renewsAt: "2026-10-01T03:00:00Z",
  },
  monthlyTokenLimit: null,
  totalTokens: 42,
  remainingTokens: null,
  estimatedCostUsd: 0,
  hasUnknownCosts: false,
  ttfbP95Ms: null,
  daily: [],
  records: [],
  totalRecords: 42,
  page: 999,
  pageSize: 20,
  pendingAttempts: 0,
  activeAttempts: 0,
};

beforeEach(() => vi.clearAllMocks());

describe("profile page", () => {
  it("loads the last valid report page when the query is above the available range", async () => {
    getPersonalAiUsageReport
      .mockResolvedValueOnce(report)
      .mockResolvedValueOnce({ ...report, page: 3 });
    const { default: ProfilePage } = await import("@/app/(private)/(shell)/perfil/page");

    render(await ProfilePage({ searchParams: Promise.resolve({ page: "999" }) }));

    expect(getPersonalAiUsageReport.mock.calls.map(([, page]) => page)).toEqual([999, 3]);
    expect(screen.getByRole("link", { name: "Página anterior" }).getAttribute("href")).toBe("/perfil?page=2");
    expect(screen.queryByRole("link", { name: "Próxima página" })).toBeNull();
  });

  it("normalizes an empty report to its only valid page", async () => {
    getPersonalAiUsageReport
      .mockResolvedValueOnce({ ...report, totalRecords: 0 })
      .mockResolvedValueOnce({ ...report, totalRecords: 0, page: 1 });
    const { default: ProfilePage } = await import("@/app/(private)/(shell)/perfil/page");

    render(await ProfilePage({ searchParams: Promise.resolve({ page: "999" }) }));

    expect(getPersonalAiUsageReport.mock.calls.map(([, page]) => page)).toEqual([999, 1]);
    expect(screen.queryByRole("link", { name: "Página anterior" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Próxima página" })).toBeNull();
  });
});
