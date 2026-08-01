import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";

const validPayload = {
  salesFramework: "SPIN Selling",
  idealCustomerProfile: "Empresas SaaS B2B com 10 a 50 SDRs",
  productPainPoints: ["Rampagem lenta", "Baixa padronização"],
  commonObjections: ["Sem budget", "Ja treinamos internamente"],
  averageTicket: 42000,
  market: "SaaS B2B",
  decisionCriteria: ["ROI", "segurança", "tempo de implantação"],
};

describe("tenant config admin route", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/auth/route-guard");
    vi.doUnmock("@/lib/supabase/store");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("returns the authenticated tenant config for admins", async () => {
    const getTenantConfig = vi.fn().mockResolvedValue(demoTenantConfig);
    const updateTenantConfig = vi.fn();

    mockTenantConfigRoute({ getTenantConfig, updateTenantConfig });

    const { GET } = await import("@/app/api/admin/tenant-config/route");
    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(getTenantConfig).toHaveBeenCalledWith(
      expect.objectContaining({ tenant: demoTenant, user: demoUsers[0] })
    );
    expect(payload).toEqual({ config: demoTenantConfig, demoMode: false });
  });

  it("persists a valid config against the authenticated tenant", async () => {
    const getTenantConfig = vi.fn();
    const updateTenantConfig = vi.fn().mockResolvedValue({
      mode: "persisted",
      auditId: "audit-1",
      config: { ...demoTenantConfig, ...validPayload },
    });

    mockTenantConfigRoute({ getTenantConfig, updateTenantConfig });

    const { POST } = await import("@/app/api/admin/tenant-config/route");
    const response = await POST(
      new Request("https://app.test/api/admin/tenant-config", {
        method: "POST",
        body: JSON.stringify(validPayload),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(updateTenantConfig).toHaveBeenCalledWith(
      expect.objectContaining({ tenant: demoTenant, user: demoUsers[0] }),
      validPayload
    );
    expect(payload.audit).toMatchObject({
      id: "audit-1",
      actorId: demoUsers[0].id,
      action: "tenant_config.updated",
      mode: "persisted",
    });
    expect(payload.config.idealCustomerProfile).toBe(validPayload.idealCustomerProfile);
  });

  it("rejects invalid config payloads before persistence", async () => {
    const getTenantConfig = vi.fn();
    const updateTenantConfig = vi.fn();

    mockTenantConfigRoute({ getTenantConfig, updateTenantConfig });

    const { POST } = await import("@/app/api/admin/tenant-config/route");
    const response = await POST(
      new Request("https://app.test/api/admin/tenant-config", {
        method: "POST",
        body: JSON.stringify({
          ...validPayload,
          idealCustomerProfile: "curto",
          productPainPoints: [],
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(updateTenantConfig).not.toHaveBeenCalled();
    expect(payload.error).toBe("Configuração inválida");
    expect(payload.issues.fieldErrors).toHaveProperty("productPainPoints");
  });
});

function mockTenantConfigRoute(input: {
  getTenantConfig: ReturnType<typeof vi.fn>;
  updateTenantConfig: ReturnType<typeof vi.fn>;
}) {
  vi.doMock("@/lib/auth/route-guard", () => ({
    requireRouteActor: vi.fn().mockResolvedValue({
      user: demoUsers[0],
      tenant: demoTenant,
      supabaseUserId: demoUsers[0].id,
      demoMode: false,
    }),
    authRouteErrorResponse: vi.fn(() => null),
  }));
  vi.doMock("@/lib/supabase/store", () => ({
    getTenantConfig: input.getTenantConfig,
    updateTenantConfig: input.updateTenantConfig,
  }));
}
