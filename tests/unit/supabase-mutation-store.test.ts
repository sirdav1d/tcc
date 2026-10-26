import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/types/auth";
import { tenantConfigPayload } from "./support/tenant-config";

const actor: CurrentActor = {
  user: demoUsers[0],
  tenant: demoTenant,
  supabaseUserId: demoUsers[0].id,
  demoMode: false,
};

describe("Supabase mutation store", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/supabase/admin-client");
    vi.doUnmock("@/lib/supabase/clients");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("does not create remote mutations when Supabase public configuration is absent", async () => {
    const client = { from: vi.fn(), rpc: vi.fn() };
    mockMutationClient(client, false);
    const { recordCrmFieldEvent } = await import("@/lib/supabase/mutation-store");

    await expect(
      recordCrmFieldEvent({
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        sessionId: "session-1",
        session: {},
        telemetry: [],
      })
    ).resolves.toEqual({ mode: "demo" });
    expect(client.from).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("sends all atomic mutation contracts through their dedicated RPCs", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    mockMutationClient({ from: vi.fn(), rpc });
    const { recordCrmFieldEvent } = await import(
      "@/lib/supabase/mutation-store"
    );

    await recordCrmFieldEvent({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: "session-1",
      session: { crmState: { pain: "Receita" } },
      telemetry: [],
    });

    expect(rpc).toHaveBeenCalledWith("record_crm_field_event", expect.any(Object));
  });

  it("returns failures from atomic RPCs rather than masking them as a successful write", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: { message: "transaction aborted" } });
    mockMutationClient({ from: vi.fn(), rpc });
    const { recordCrmFieldEvent } = await import("@/lib/supabase/mutation-store");

    await expect(
      recordCrmFieldEvent({
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        sessionId: "session-1",
        session: {},
        telemetry: [],
      })
    ).resolves.toEqual({ mode: "failed", error: "transaction aborted" });
  });

  it("rejects an invalid tenant configuration before opening an administrative client", async () => {
    const client = { from: vi.fn(), rpc: vi.fn() };
    mockMutationClient(client);
    const { updateTenantConfig } = await import("@/lib/supabase/mutation-store");

    await expect(
      updateTenantConfig(actor, { ...tenantConfigPayload, averageTicket: -1 })
    ).rejects.toThrow("Configuração comercial inválida.");
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("returns normalized tenant configuration in explicit demo mode", async () => {
    const client = { from: vi.fn(), rpc: vi.fn() };
    mockMutationClient(client, true);
    const { updateTenantConfig } = await import("@/lib/supabase/mutation-store");

    const result = await updateTenantConfig({ ...actor, demoMode: true }, tenantConfigPayload);

    expect(result).toMatchObject({
      mode: "demo",
      auditId: null,
      config: {
        tenantId: actor.tenant.id,
        salesFramework: tenantConfigPayload.salesFramework,
        averageTicket: tenantConfigPayload.averageTicket,
        updatedAt: expect.any(String),
      },
    });
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("rejects an incomplete atomic tenant configuration response", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: { config: null, audit_id: null },
      error: null,
    });
    mockMutationClient({ from: vi.fn(), rpc });
    const { updateTenantConfig } = await import("@/lib/supabase/mutation-store");

    await expect(updateTenantConfig(actor, tenantConfigPayload)).rejects.toThrow(
      "Configuração comercial não foi registrada atomicamente."
    );
  });


});

function mockMutationClient(
  client: { from: ReturnType<typeof vi.fn>; rpc?: ReturnType<typeof vi.fn> },
  configured = true
) {
  vi.doMock("@/lib/supabase/admin-client", () => ({
    createAdminSupabaseClient: vi.fn(() => client),
  }));
  vi.doMock("@/lib/supabase/clients", () => ({
    hasSupabasePublicEnv: vi.fn(() => configured),
  }));
}
