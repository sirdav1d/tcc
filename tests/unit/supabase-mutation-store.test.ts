import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/lib/auth/current-user";
import type { UserJourney } from "@/types/domain";
import { tenantConfigPayload } from "./support/tenant-config";

const actor: CurrentActor = {
  user: demoUsers[0],
  tenant: demoTenant,
  supabaseUserId: demoUsers[0].id,
  demoMode: false,
};

const journey: UserJourney = {
  id: "journey-1",
  userId: actor.user.id,
  currentLevel: 2 as const,
  phase: "simulation" as const,
  bossFightsUnlocked: { 0: true, 1: true, 2: false, 3: false, 4: false, 5: false },
  recoveryWinsNeeded: 0,
  consecutiveSimulationWins: 1,
  completedLevels: [0, 1],
};

describe("Supabase mutation store", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/supabase/admin-client");
    vi.doUnmock("@/lib/supabase/clients");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("starts a persisted simulation session with actor ownership and the given state", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    mockMutationClient({ from: vi.fn(() => ({ upsert })) });
    const { ensureSimulationSession } = await import("@/lib/supabase/mutation-store");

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

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "session-1",
        tenant_id: actor.tenant.id,
        user_id: actor.user.id,
        patience_start: 64,
        patience_current: 64,
        status: "active",
        attempt_seed: "seed-1",
      }),
      { onConflict: "id" }
    );
  });

  it("uses empty optional simulation state and reports a failed persistence", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: { message: "session denied" } });
    mockMutationClient({ from: vi.fn(() => ({ upsert })) });
    const { ensureSimulationSession } = await import("@/lib/supabase/mutation-store");

    await expect(
      ensureSimulationSession(actor, {
        sessionId: "session-1",
        levelId: 1,
        phase: "simulation",
        currentPatience: 70,
      })
    ).resolves.toEqual({ mode: "failed", error: "session denied" });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ crm_state: {}, attempt_seed: null, persona_context: {} }),
      { onConflict: "id" }
    );
  });

  it("does not create remote mutations when Supabase public configuration is absent", async () => {
    const client = { from: vi.fn(), rpc: vi.fn() };
    mockMutationClient(client, false);
    const {
      ensureSimulationSession,
      saveUserJourney,
      completeLevelZero,
      commitSimulationOutcome,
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
    await expect(saveUserJourney(actor, journey)).resolves.toEqual({ mode: "demo" });
    await expect(
      completeLevelZero({
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        sessionId: "session-1",
        journey,
        telemetry: [],
      })
    ).resolves.toEqual({ mode: "demo" });
    await expect(
      commitSimulationOutcome({
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        sessionId: "session-1",
        journey,
        session: {},
        usage: {},
        telemetry: [],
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

  it("serializes journeys for an admin upsert and preserves the failure reason", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    mockMutationClient({ from: vi.fn(() => ({ upsert })) });
    const { saveUserJourney } = await import("@/lib/supabase/mutation-store");

    await expect(saveUserJourney(actor, journey)).resolves.toEqual({ mode: "persisted" });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        tenant_id: actor.tenant.id,
        user_id: actor.user.id,
        current_level: 2,
        completed_levels: [0, 1],
      }),
      { onConflict: "tenant_id,user_id" }
    );
  });

  it("sends all atomic mutation contracts through their dedicated RPCs", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    mockMutationClient({ from: vi.fn(), rpc });
    const { completeLevelZero, commitSimulationOutcome, recordCrmFieldEvent } = await import(
      "@/lib/supabase/mutation-store"
    );

    await completeLevelZero({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: "session-1",
      journey,
      telemetry: [{ verb: "completed" }],
    });
    await commitSimulationOutcome({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: "session-1",
      journey,
      session: { phase: "simulation", currentPatience: 44, status: "completed" },
      usage: { model: "test" },
      telemetry: [],
    });
    await recordCrmFieldEvent({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: "session-1",
      session: { crmState: { pain: "Receita" } },
      telemetry: [],
    });

    expect(rpc).toHaveBeenNthCalledWith(1, "complete_level_zero", expect.objectContaining({
      p_next_journey: expect.objectContaining({ current_level: 2 }),
    }));
    expect(rpc).toHaveBeenNthCalledWith(2, "commit_simulation_outcome", expect.objectContaining({
      p_session: expect.objectContaining({ patience_current: 44, status: "completed" }),
    }));
    expect(rpc).toHaveBeenNthCalledWith(3, "record_crm_field_event", expect.any(Object));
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

  it("preserves a journey upsert failure as a discriminated persistence result", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: { message: "journey denied" } });
    mockMutationClient({ from: vi.fn(() => ({ upsert })) });
    const { saveUserJourney } = await import("@/lib/supabase/mutation-store");

    await expect(saveUserJourney(actor, journey)).resolves.toEqual({
      mode: "failed",
      error: "journey denied",
    });
  });

  it("creates a local TAM response in demo mode without a remote mutation", async () => {
    const client = { from: vi.fn(), rpc: vi.fn() };
    mockMutationClient(client, true);
    const { persistTamResponse } = await import("@/lib/supabase/mutation-store");

    const result = await persistTamResponse(
      { ...actor, demoMode: true },
      {
        perceivedUsefulness: 5,
        perceivedEaseOfUse: 4,
        behavioralIntention: 3,
      }
    );

    expect(result).toMatchObject({
      mode: "demo",
      response: {
        id: expect.any(String),
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        perceivedUsefulness: 5,
        createdAt: expect.any(String),
      },
    });
    expect(client.from).not.toHaveBeenCalled();
  });

  it("persists TAM under actor ownership and maps the generated identifiers", async () => {
    const single = vi.fn().mockResolvedValue({
      data: { id: "tam-1", created_at: "2026-08-15T10:00:00.000Z" },
      error: null,
    });
    const select = vi.fn(() => ({ single }));
    const insert = vi.fn(() => ({ select }));
    mockMutationClient({ from: vi.fn(() => ({ insert })) });
    const { persistTamResponse } = await import("@/lib/supabase/mutation-store");
    const input = {
      perceivedUsefulness: 5,
      perceivedEaseOfUse: 4,
      behavioralIntention: 3,
      comments: "Feedback acadêmico",
    };

    await expect(persistTamResponse(actor, input)).resolves.toEqual({
      mode: "persisted",
      response: {
        id: "tam-1",
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        ...input,
        createdAt: "2026-08-15T10:00:00.000Z",
      },
    });
    expect(insert).toHaveBeenCalledWith({
      tenant_id: actor.tenant.id,
      user_id: actor.user.id,
      perceived_usefulness: 5,
      perceived_ease_of_use: 4,
      behavioral_intention: 3,
      comments: "Feedback acadêmico",
    });
  });

  it("propagates a failed TAM insert without fabricating a response", async () => {
    const single = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "tam denied" },
    });
    const select = vi.fn(() => ({ single }));
    const insert = vi.fn(() => ({ select }));
    mockMutationClient({ from: vi.fn(() => ({ insert })) });
    const { persistTamResponse } = await import("@/lib/supabase/mutation-store");

    await expect(
      persistTamResponse(actor, {
        perceivedUsefulness: 5,
        perceivedEaseOfUse: 4,
        behavioralIntention: 3,
      })
    ).rejects.toThrow("tam denied");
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
