import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { mockActionGuard, resetActionTestModules } from "./support/actions";
import { buildAdminActor } from "./support/actors";
import {
  expectTenantConfigPersistence,
  tenantConfigPayload,
} from "./support/tenant-config";

describe("saveTenantConfigAction", () => {
  afterEach(() => resetActionTestModules(["@/lib/supabase/mutation-store"]));

  it("rejects an invalid payload before authenticating or persisting", async () => {
    const mocks = mockTenantConfigAction();
    const { saveTenantConfigAction } = await import("@/actions/tenant-config");

    const result = await saveTenantConfigAction({ ...tenantConfigPayload, productPainPoints: [] });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.requireActionActor).not.toHaveBeenCalled();
    expect(mocks.updateTenantConfig).not.toHaveBeenCalled();
  });

  it("uses the authenticated admin tenant instead of payload identity", async () => {
    const mocks = mockTenantConfigAction();
    const { saveTenantConfigAction } = await import("@/actions/tenant-config");

    const result = await saveTenantConfigAction({ ...tenantConfigPayload, tenantId: "attacker-tenant" });

    expectTenantConfigPersistence({
      result,
      ...mocks,
      persistedConfig: demoTenantConfig,
      payload: tenantConfigPayload,
    });
  });

  it("returns an error when the atomic persistence wrapper fails", async () => {
    mockTenantConfigAction({ error: new Error("atomic write failed") });
    const { saveTenantConfigAction } = await import("@/actions/tenant-config");

    const result = await saveTenantConfigAction(tenantConfigPayload);

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
  });
});

function mockTenantConfigAction({ error }: { error?: Error } = {}) {
  const requireActionActor = mockActionGuard(buildAdminActor(), "Falha ao salvar configuração.");
  const updateTenantConfig = error
    ? vi.fn().mockRejectedValue(error)
    : vi.fn().mockResolvedValue({
        config: demoTenantConfig,
        auditId: "audit-1",
        mode: "persisted",
      });

  vi.doMock("@/lib/supabase/mutation-store", () => ({ updateTenantConfig }));
  vi.doMock("next/cache", () => ({ revalidatePath: vi.fn() }));
  return { requireActionActor, updateTenantConfig };
}
