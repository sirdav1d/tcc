import { expect, it } from "vitest";
import { simulationMessagePayloadSchema } from "@/lib/validation/simulation";
const payload = { sessionId: "11111111-1111-4111-8111-111111111111", requestId: "22222222-2222-4222-8222-222222222222", expectedStateVersion: 0, message: "Qual o perfil da empresa?" };
it.each(["currentPatience", "journey", "phase", "levelId", "tenantId", "userId", "crmState"])("rejects client authority %s", (key) => {
  expect(simulationMessagePayloadSchema.safeParse({ ...payload, [key]: 100 }).success).toBe(false);
});
it("accepts the minimal persisted turn contract", () => {
  expect(simulationMessagePayloadSchema.parse(payload)).toEqual(payload);
});

import { vi, beforeEach } from "vitest";
import { startSimulationAttemptSchema, restartSimulationAttemptSchema, syncSimulationClockSchema, crmPatchSchema, attemptViewSchema } from "@/lib/validation/simulation";
import { buildSdrActor } from "./support/actors";
import { buildJourney } from "./support/simulation";
const rpc = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc }) }));
const view = { id: payload.sessionId, levelId: 1, phase: "simulation", status: "active", stateVersion: 0, crmVersion: 0, patience: 70, crm: { company: "", contactName: "", authority: "", pain: "", budget: "", timing: "", nextStep: "", scheduledAt: "", notes: "" }, messages: [], serverNow: "2026-09-07T00:00:00Z", activeElapsedMs: 0, clockPaused: false };
beforeEach(() => rpc.mockReset());
it("rejects authority and overrides in start, restart and CRM", () => {
  const start = { requestId: payload.requestId, expectedJourneyVersion: 0, phase: "simulation" };
  expect(startSimulationAttemptSchema.safeParse({ ...start, levelId: 5 }).success).toBe(false);
  expect(startSimulationAttemptSchema.safeParse({ ...start, phase: "warmup" }).success).toBe(false);
  expect(restartSimulationAttemptSchema.safeParse({ ...start, sessionId: payload.sessionId }).success).toBe(false);
  expect(crmPatchSchema.safeParse({ ...payload, patch: { currentPatience: 100 } }).success).toBe(false);
});
it("refuses accidental hidden fields in a public projection", () => {
  expect(attemptViewSchema.safeParse({ ...view, scenarioSnapshot: { seed: "secret" } }).success).toBe(false);
});
it("resumes persisted state without writing or recreating a session", async () => {
  const { getActiveAttempt } = await import("@/lib/supabase/simulation-store");
  const actor = buildSdrActor({ demoMode: false }); actor.supabaseUserId = actor.user.id;
  rpc.mockResolvedValue({ data: { ...view, patience: 31 }, error: null });
  expect(await getActiveAttempt(actor)).toMatchObject({ id: payload.sessionId, patience: 31 });
  expect(rpc).toHaveBeenCalledWith("get_active_simulation_attempt", { p_tenant_id: actor.tenant.id, p_user_id: actor.user.id });
});
it("returns a stable conflict carrying only an authorized projection", async () => {
  const { startSimulationAttempt, SimulationStateConflict } = await import("@/lib/supabase/simulation-store");
  const actor = buildSdrActor({ demoMode: false }); actor.supabaseUserId = actor.user.id;
  rpc.mockResolvedValue({ data: { code: "state-conflict", attempt: view, journeyVersion: 4 }, error: null });
  await expect(startSimulationAttempt(actor, { requestId: payload.requestId, phase: "simulation", expectedJourneyVersion: 0 })).rejects.toBeInstanceOf(SimulationStateConflict);
});
it("actions derive identity from authentication and reject client identity fields", async () => {
  const actor = buildSdrActor({ demoMode: false }); actor.supabaseUserId = actor.user.id;
  vi.doMock("@/lib/auth/action-guard", () => ({
    requireActionActor: vi.fn(async () => actor),
    actionValidationError: () => ({ ok: false, error: "Invalid" }),
    actionErrorResult: () => ({ ok: false, error: "Unavailable" }),
  }));
  const { startSimulationAttemptAction, syncSimulationClockAction } = await import("@/actions/simulation");
  const input = { requestId: payload.requestId, expectedJourneyVersion: 0, phase: "simulation" };
  expect(await startSimulationAttemptAction({ ...input, tenantId: "foreign" })).toMatchObject({ ok: false });
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: { attempt: view }, error: null });
  expect(await startSimulationAttemptAction(input)).toMatchObject({ ok: true, attempt: { patience: 70 } });
  expect(rpc).toHaveBeenCalledWith("start_simulation_attempt", expect.objectContaining({ p_user_id: actor.user.id, p_tenant_id: actor.tenant.id }));
  expect(syncSimulationClockSchema.safeParse({ sessionId: payload.sessionId, clientNow: Date.now() }).success).toBe(false);
  const synchronizedJourney = buildJourney({ currentLevel: 5, phase: "simulation", recoveryWinsNeeded: 2 });
  rpc.mockResolvedValue({ data: { attempt: view, journey: synchronizedJourney }, error: null });
  expect(await syncSimulationClockAction({ sessionId: payload.sessionId })).toMatchObject({
    ok: true,
    attempt: { id: payload.sessionId },
    journey: { phase: "simulation", recoveryWinsNeeded: 2 },
  });
  expect(rpc).toHaveBeenLastCalledWith("sync_simulation_clock", {
    p_session_id: payload.sessionId,
    p_tenant_id: actor.tenant.id,
    p_user_id: actor.user.id,
  });
});
