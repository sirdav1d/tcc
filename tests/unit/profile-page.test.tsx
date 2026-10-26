import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";
import type { PersonalAiUsageReport } from "@/types/ai-usage";

const { getPersonalAiUsageReport } = vi.hoisted(() => ({
  getPersonalAiUsageReport: vi.fn(),
}));
const features = vi.hoisted(() => ({ personalAi: true }));
vi.mock("@/constants/ai-usage", async (original) => ({ ...await original<typeof import("@/constants/ai-usage")>(), get PERSONAL_AI_PROVIDER_ENABLED() { return features.personalAi; } }));
vi.mock("@/components/profile/profile-avatar-form", () => ({ ProfileAvatarForm: () => null }));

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

beforeEach(() => { vi.clearAllMocks(); features.personalAi = true; });

describe("profile page", () => {
  it("does not fetch or expose personal usage and limits before BYOK is supported", async () => {
    features.personalAi = false;
    const { default: ProfilePage } = await import("@/app/(private)/(shell)/perfil/page");
    render(await ProfilePage({ searchParams: Promise.resolve({}) }));
    expect(getPersonalAiUsageReport).not.toHaveBeenCalled();
    expect(screen.queryByRole("form", { name: "Limite mensal" })).toBeNull();
    expect(screen.getByRole("form", { name: "Dados pessoais" })).toBeTruthy();
  });
  it("loads the last valid report page when the query is above the available range", async () => {
    await renderProfilePage(report, { ...report, page: 3 });

    expect(getPersonalAiUsageReport.mock.calls.map(([, page]) => page)).toEqual([999, 3]);
    expect(screen.getByRole("link", { name: "Página anterior" }).getAttribute("href")).toBe("/perfil?page=2");
    expect(screen.queryByRole("link", { name: "Próxima página" })).toBeNull();
  });

  it("normalizes an empty report to its only valid page", async () => {
    await renderProfilePage(
      { ...report, totalRecords: 0 },
      { ...report, totalRecords: 0, page: 1 },
    );

    expect(getPersonalAiUsageReport.mock.calls.map(([, page]) => page)).toEqual([999, 1]);
    expect(screen.queryByRole("link", { name: "Página anterior" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Próxima página" })).toBeNull();
  });
});

async function renderProfilePage(
  firstReport: PersonalAiUsageReport,
  normalizedReport: PersonalAiUsageReport,
) {
  getPersonalAiUsageReport
    .mockResolvedValueOnce(firstReport)
    .mockResolvedValueOnce(normalizedReport);
  const { default: ProfilePage } = await import("@/app/(private)/(shell)/perfil/page");

  render(await ProfilePage({ searchParams: Promise.resolve({ page: "999" }) }));
}
