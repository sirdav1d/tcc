import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { mockActionGuard, resetActionTestModules } from "./support/actions";
import { buildAdminActor } from "./support/actors";
import {
  expectTenantConfigPersistence,
  tenantConfigPayload,
} from "./support/tenant-config";

const description =
  "Vendemos software para fintechs B2B com ticket médio de 42000, foco em rampagem de SDRs e segurança.";
const extractedConfig = {
  ...tenantConfigPayload,
  idealCustomerProfile: "Fintechs B2B com time de SDR em rampagem",
  market: "Fintech B2B",
};

describe("extractTenantConfigAction", () => {
  afterEach(() =>
    resetActionTestModules(["@/lib/ai/onboarding", "@/lib/supabase/mutation-store"])
  );

  it("rejects descriptions outside the supported range before calling AI", async () => {
    const mocks = mockOnboardingAction();
    const { extractTenantConfigAction } = await import("@/actions/onboarding");

    const result = await extractTenantConfigAction({ description: "curta", persist: true });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.requireActionActor).not.toHaveBeenCalled();
    expect(mocks.extractTenantConfigFromText).not.toHaveBeenCalled();
  });

  it("extracts and persists only for the authenticated admin tenant", async () => {
    const mocks = mockOnboardingAction();
    const { extractTenantConfigAction } = await import("@/actions/onboarding");

    const result = await extractTenantConfigAction({ description, persist: true, tenantId: "attacker" });

    expectTenantConfigPersistence({
      result,
      ...mocks,
      persistedConfig: demoTenantConfig,
      payload: extractedConfig,
    });
  });

  it("returns a preview without calling the persistence wrapper", async () => {
    const mocks = mockOnboardingAction();
    const { extractTenantConfigAction } = await import("@/actions/onboarding");

    const result = await extractTenantConfigAction({ description, persist: false });

    expect(result).toMatchObject({ ok: true, config: extractedConfig, persistence: { mode: "preview" } });
    expect(mocks.updateTenantConfig).not.toHaveBeenCalled();
  });
});

function mockOnboardingAction() {
  const requireActionActor = mockActionGuard(
    buildAdminActor(),
    "Falha ao extrair configuração comercial."
  );
  const extractTenantConfigFromText = vi.fn().mockResolvedValue(extractedConfig);
  const updateTenantConfig = vi.fn().mockResolvedValue({
    config: demoTenantConfig,
    auditId: "audit-1",
    mode: "persisted",
  });

  vi.doMock("@/lib/ai/onboarding", () => ({ extractTenantConfigFromText }));
  vi.doMock("@/lib/supabase/mutation-store", () => ({ updateTenantConfig }));
  vi.doMock("next/cache", () => ({ revalidatePath: vi.fn() }));
  return { requireActionActor, extractTenantConfigFromText, updateTenantConfig };
}
