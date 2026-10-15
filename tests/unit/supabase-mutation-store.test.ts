import { afterEach, describe, expect, it, vi } from "vitest";
import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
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

  it("starts a persisted simulation session with actor ownership and the given state", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const { ensureSimulationSession } = await mockSessionPreparation(rpc);

    await expect(
      ensureSimulationSession(actor, {
        sessionId: "session-1",
        levelId: 2,
        phase: "simulation",
        currentPatience: 64,
        crmState: { pain: "Perde receita" },
        attemptSeed: "seed-1",
        personaContext: {
          attemptSeed: "seed-1",
          persona: { name: "Ana", role: "Diretora", disc: "I", mood: "curioso" },
          behaviorDirectives: [],
        },
      })
    ).resolves.toEqual({ mode: "persisted" });

    expect(rpc).toHaveBeenCalledWith("ensure_owned_simulation_session", {
      p_session_id: "session-1", p_tenant_id: actor.tenant.id, p_user_id: actor.user.id,
      p_level_id: 2, p_phase: "simulation", p_current_patience: INITIAL_LEAD_PATIENCE,
      p_crm_state: { pain: "Perde receita" }, p_attempt_seed: "seed-1",
      p_persona_context: expect.objectContaining({ attemptSeed: "seed-1" }),
    });
  });

  it("normalizes optional state and hides database details on preparation failure", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: { message: "private tenant details" } });
    const { ensureSimulationSession } = await mockSessionPreparation(rpc);
    await expect(ensureSimulationSession(actor, {
      sessionId: "session-1", levelId: 1, phase: "simulation", currentPatience: 70,
    })).resolves.toEqual({ mode: "failed", error: "Sessão inválida ou indisponível." });
    expect(rpc).toHaveBeenCalledWith("ensure_owned_simulation_session", expect.objectContaining({
      p_crm_state: {}, p_attempt_seed: null, p_persona_context: {},
    }));
  });

  it.each(["same-tenant", "other-tenant", "completed"])(
    "never sends an ownership-changing upsert for a %s session", async (scenario) => {
      const victim = {
        id: "victim-session", tenant_id: scenario === "other-tenant" ? "other" : actor.tenant.id,
        user_id: scenario === "completed" ? actor.user.id : "colleague",
        status: scenario === "completed" ? "completed" : "active",
        crm_state: { pain: "Original" }, patience_current: 31, attempt_seed: "original",
      };
      const before = structuredClone(victim);
      const upsert = vi.fn(async (row) => { Object.assign(victim, row); return { error: null }; });
      const rpc = vi.fn().mockResolvedValue({ error: { message: "Invalid session" } });
      mockMutationClient({ from: vi.fn(() => ({ upsert })), rpc });
      const { ensureSimulationSession } = await import("@/lib/supabase/mutation-store");
      const result = await ensureSimulationSession(actor, {
        sessionId: victim.id, levelId: 1, phase: "simulation", currentPatience: 99,
        crmState: { pain: "Injected" }, attemptSeed: "injected",
      });
      expect(victim).toEqual(before);
      expect(result.mode).toBe("failed");
      expect(upsert).not.toHaveBeenCalled();
    }
  );

  it("does not create remote mutations when Supabase public configuration is absent", async () => {
    const client = { from: vi.fn(), rpc: vi.fn() };
    mockMutationClient(client, false);
    const {
      ensureSimulationSession,
      recordCrmFieldEvent,
    } = await import("@/lib/supabase/mutation-store");

    await expect(
      ensureSimulationSession(actor, {
        sessionId: "session-1",
        levelId: 1,
        phase: "simulation",
        currentPatience: 70,
      })
    ).resolves.toEqual({ mode: "demo" });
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

async function mockSessionPreparation(rpc: ReturnType<typeof vi.fn>) {
  mockMutationClient({ from: vi.fn(() => ({ upsert: vi.fn().mockResolvedValue({ error: null }) })), rpc });
  return import("@/lib/supabase/mutation-store");
}
