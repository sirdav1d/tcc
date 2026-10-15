import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";

describe("admin analytics route", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/auth/route-guard");
    vi.doUnmock("@/lib/supabase/store");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("returns the persisted analytics snapshot for an authorized admin", async () => {
    const actor = buildAdminActor({ demoMode: true });
    const analytics = {
      activeSdrs: 3,
      averagePatienceRetention: 72,
      bossWinRate: 50,
      aiTokensUsed: 2100,
      averageCostPerSession: 0.01,
      ttfbP95Ms: 180,
      gaps: [{ label: "authority", value: 33 }],
      progressByLevel: [{ level: "N2", completed: 1, inProgress: 2 }],
      patienceTrend: [{ day: "2026-06-27", average: 72 }],
    };
    const requireRouteActor = vi.fn().mockResolvedValue(actor);
    const getAnalyticsForActor = vi.fn().mockResolvedValue(analytics);

    vi.doMock("@/lib/auth/route-guard", () => ({
      requireRouteActor,
      authRouteErrorResponse: vi.fn(() => null),
    }));
    vi.doMock("@/lib/supabase/store", () => ({ getAnalyticsForActor }));
    const { GET } = await import("@/app/api/admin/analytics/route");

    const response = await GET(new Request("https://app.test/api/admin/analytics?period=30d"));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      analytics,
      demoMode: true,
      range: expect.objectContaining({ query: expect.stringContaining("from=") }),
    });
    expect(requireRouteActor).toHaveBeenCalledWith("admin");
    expect(getAnalyticsForActor).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ query: expect.stringContaining("from=") })
    );
  });

  it("returns the known authorization response", async () => {
    const authorizationResponse = new Response(JSON.stringify({ code: "forbidden" }), { status: 403 });
    const requireRouteActor = vi.fn().mockRejectedValue(new Error("forbidden"));
    const authRouteErrorResponse = vi.fn().mockReturnValue(authorizationResponse);

    vi.doMock("@/lib/auth/route-guard", () => ({ requireRouteActor, authRouteErrorResponse }));
    vi.doMock("@/lib/supabase/store", () => ({ getAnalyticsForActor: vi.fn() }));
    const { GET } = await import("@/app/api/admin/analytics/route");

    const response = await GET(new Request("https://app.test/api/admin/analytics"));

    expect(response.status).toBe(403);
    expect(authRouteErrorResponse).toHaveBeenCalledOnce();
  });

  it("returns a validation error for an inverted period before reading analytics", async () => {
    vi.doMock("@/lib/auth/route-guard", () => ({
      requireRouteActor: vi.fn().mockResolvedValue(buildAdminActor()),
      authRouteErrorResponse: vi.fn(() => null),
    }));
    const getAnalyticsForActor = vi.fn();
    vi.doMock("@/lib/supabase/store", () => ({ getAnalyticsForActor }));
    const { GET } = await import("@/app/api/admin/analytics/route");
    const response = await GET(new Request("https://app.test/api/admin/analytics?from=2024-01-31&to=2024-01-01"));
    expect(response.status).toBe(400);
    expect(getAnalyticsForActor).not.toHaveBeenCalled();
  });

  it("rethrows an unknown store failure", async () => {
    const failure = new Error("store offline");
    vi.doMock("@/lib/auth/route-guard", () => ({
      requireRouteActor: vi.fn().mockResolvedValue(buildAdminActor()),
      authRouteErrorResponse: vi.fn(() => null),
    }));
    vi.doMock("@/lib/supabase/store", () => ({
      getAnalyticsForActor: vi.fn().mockRejectedValue(failure),
    }));
    const { GET } = await import("@/app/api/admin/analytics/route");

    await expect(GET(new Request("https://app.test/api/admin/analytics"))).rejects.toBe(failure);
  });
});
