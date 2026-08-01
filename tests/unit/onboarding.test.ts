import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";

const extractedConfig = {
  salesFramework: "SPIN Selling",
  idealCustomerProfile: "Fintechs B2B com time de SDR em rampagem",
  productPainPoints: ["Rampagem lenta", "Baixa padronização"],
  commonObjections: ["Sem budget", "Ja treinamos internamente"],
  averageTicket: 42000,
  market: "Fintech B2B",
  decisionCriteria: ["ROI", "segurança", "tempo de implantação"],
};

describe("onboarding extraction route", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/auth/route-guard");
    vi.doUnmock("@/lib/ai/onboarding");
    vi.doUnmock("@/lib/supabase/store");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("extracts and persists tenant config by default", async () => {
    const updateTenantConfig = vi.fn().mockResolvedValue({
      mode: "persisted",
      auditId: "audit-1",
      config: {
        ...demoTenantConfig,
        ...extractedConfig,
      },
    });

    mockOnboardingRoute({ updateTenantConfig });

    const { POST } = await import("@/app/api/onboarding/extract/route");
    const response = await POST(
      new Request("https://app.test/api/onboarding/extract", {
        method: "POST",
        body: JSON.stringify({
          description:
            "Vendemos software para fintechs B2B com ticket médio 42000, foco em rampagem de SDRs e segurança.",
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(updateTenantConfig).toHaveBeenCalledWith(
      expect.objectContaining({ tenant: demoTenant }),
      extractedConfig
    );
    expect(payload.config.idealCustomerProfile).toBe(extractedConfig.idealCustomerProfile);
    expect(payload.persistence).toEqual({ mode: "persisted", auditId: "audit-1" });
  });

  it("supports preview extraction without persistence when requested", async () => {
    const updateTenantConfig = vi.fn();

    mockOnboardingRoute({ updateTenantConfig });

    const { POST } = await import("@/app/api/onboarding/extract/route");
    const response = await POST(
      new Request("https://app.test/api/onboarding/extract", {
        method: "POST",
        body: JSON.stringify({
          description:
            "Vendemos software para fintechs B2B com ticket médio 42000, foco em rampagem de SDRs e segurança.",
          persist: false,
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(updateTenantConfig).not.toHaveBeenCalled();
    expect(payload.config).toEqual(extractedConfig);
    expect(payload.persistence).toEqual({ mode: "preview" });
  });
});

function mockOnboardingRoute(input: {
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
  vi.doMock("@/lib/ai/onboarding", () => ({
    extractTenantConfigFromText: vi.fn().mockResolvedValue(extractedConfig),
  }));
  vi.doMock("@/lib/supabase/store", () => ({
    updateTenantConfig: input.updateTenantConfig,
  }));
}
