import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildSdrActor } from "./support/actors";
import { buildAttempt, buildTurnResult } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { minutesAgo, openAttemptQuery } from "./support/abandoned-attempt";
import { AiUsageError } from "@/lib/ai/usage-error";
import { commitSimulationOpening, getActiveAttempt, prepareSimulationOpening, reserveSimulationTurn, restartSimulationAttempt, startSimulationAttempt, syncSimulationClock, SimulationStateConflict } from "@/lib/supabase/simulation-store";

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc, from }) }));
const actor = buildSdrActor();
const attempt = buildAttempt();
const request = { sessionId: attempt.id, requestId: "22222222-2222-4222-8222-222222222222", expectedStateVersion: 0, message: "Qual a prioridade?" };
const reserve = () => reserveSimulationTurn(actor, request, "groq/synthetic");
beforeEach(() => { rpc.mockReset(); from.mockReset(); from.mockReturnValue(openAttemptQuery(null)); });

describe("simulation store contracts", () => {
  it("prepares a pending opening with the frozen snapshot and maps an existing one to opened", async () => {
    const context = { scenarioSnapshot: { seed: "frozen" } };
    rpc.mockResolvedValueOnce({ data: { kind: "pending", attempt, context }, error: null });
    expect(await prepareSimulationOpening(actor, attempt.id)).toEqual({ kind: "pending", attempt, context });
    expect(rpc).toHaveBeenCalledWith("prepare_simulation_opening", { p_tenant_id: actor.tenant.id, p_user_id: actor.user.id, p_session_id: attempt.id });
    rpc.mockResolvedValueOnce({ data: { kind: "opened", attempt }, error: null });
    expect(await prepareSimulationOpening(actor, attempt.id)).toEqual({ kind: "opened", attempt });
  });
  it("commits the opening with persona, scenario and text, and raises a conflict with the attempt", async () => {
    const input = { sessionId: attempt.id, persona: { attemptSeed: "s" } as never, scenario: { id: "x" } as never, opening: { text: "Oi", model: "template" } };
    rpc.mockResolvedValueOnce({ data: { kind: "opened", attempt }, error: null });
    expect(await commitSimulationOpening(actor, input)).toEqual(attempt);
    expect(rpc).toHaveBeenCalledWith("commit_simulation_opening", expect.objectContaining({ p_session_id: attempt.id, p_persona: input.persona, p_scenario: input.scenario, p_opening: input.opening }));
    rpc.mockResolvedValueOnce({ data: { code: "state-conflict", attempt }, error: null });
    await expect(commitSimulationOpening(actor, input)).rejects.toBeInstanceOf(SimulationStateConflict);
  });
  it("preserves the server checklist for an active attempt", async () => {
    const checklist = [{ id: "red-flag:0", label: "Orçamento", state: "pending" }];
    rpc.mockResolvedValue({ data: buildAttempt({ levelId: 1, checklist } as never), error: null });
    expect((await getActiveAttempt(actor))?.checklist).toEqual(checklist);
  });
  it("accepts a hidden lead role while the attempt is active", async () => {
    rpc.mockResolvedValue({ data: buildAttempt({ lead: { name: "Carla Dias", role: null, disc: null } }), error: null });
    expect((await getActiveAttempt(actor))?.lead?.role).toBeNull();
  });
  it.each([null, attempt])("reads an active attempt or its authoritative absence", async (data) => {
    rpc.mockResolvedValue({ data, error: null });
    expect(await getActiveAttempt(actor)).toEqual(data);
  });
  it.each([
    { ...actor, demoMode: true },
    { ...actor, supabaseUserId: "another-user" },
    { ...actor, tenant: { ...actor.tenant, id: "another-tenant" } },
  ])("refuses incoherent server identity before calling SQL", async (invalid) => {
    await expect(getActiveAttempt(invalid)).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("replays a committed response without inventing a new reservation", async () => {
    const result = buildTurnResult(request.requestId);
    rpc.mockResolvedValue({ data: { kind: "replay", result }, error: null });
    expect(await reserve()).toEqual({ kind: "replay", result });
  });
  it.each([["message", "message"], ["qualify", "message"], ["disqualify", "message"], ["diagnosis", "diagnosis"]] as const)("reserves a %s turn in the database as %s", async (kind, stored) => {
    rpc.mockResolvedValue({ data: { kind: "replay", result: buildTurnResult(request.requestId) }, error: null });
    await reserveSimulationTurn(actor, { ...request, kind }, "groq/synthetic");
    expect(rpc).toHaveBeenCalledWith("reserve_simulation_turn", expect.objectContaining({ p_kind: stored }));
  });
  it("keeps reservation ownership, model and lease in the database request", async () => {
    const reservation = { kind: "reserved", turnId: "turn", attemptId: "usage", attempt,
      journey: buildJourney(), context: { scenarioSnapshot: { seed: "frozen" } } };
    rpc.mockResolvedValue({ data: reservation, error: null });
    expect(await reserve()).toEqual(reservation);
    expect(rpc).toHaveBeenCalledWith("reserve_simulation_turn", expect.objectContaining({
      p_tenant_id: actor.tenant.id, p_user_id: actor.user.id, p_session_id: attempt.id,
      p_message: request.message, p_model: "groq/synthetic", p_expected_state_version: 0,
    }));
  });
  it.each([
    { kind: "unknown" },
    { kind: "reserved" },
    { kind: "reserved", turnId: "turn" },
    { kind: "reserved", turnId: "turn", attemptId: "usage" },
    { kind: "reserved", turnId: "turn", attemptId: "usage", context: {} },
  ])("rejects an incomplete reservation without returning partially trusted data", async (data) => {
    rpc.mockResolvedValue({ data, error: null });
    await expect(reserve()).rejects.toThrow();
  });
  it.each(["ai-limit-reached", "ai-operation-active", "ai-usage-pending"])("preserves quota rejection %s", async (code) => {
    rpc.mockResolvedValue({ data: { code, limit: 0, used: 123, renewsAt: "2026-10-01T03:00:00Z" }, error: null });
    await expect(reserve()).rejects.toMatchObject({ code, payload: { limit: 0, used: 123 } });
    await expect(reserve()).rejects.toBeInstanceOf(AiUsageError);
  });
  it.each([undefined, attempt])("returns conflict state only when supplied by SQL", async (current) => {
    rpc.mockResolvedValue({ data: { code: "state-conflict", attempt: current }, error: null });
    await expect(reserve()).rejects.toMatchObject({ code: "state-conflict", attempt: current ?? null });
  });
  it.each([undefined, attempt])("preserves journey version on a start conflict", async (current) => {
    rpc.mockResolvedValue({ data: { code: "state-conflict", attempt: current, journeyVersion: 8 }, error: null });
    const promise = startSimulationAttempt(actor, { requestId: request.requestId, expectedJourneyVersion: 7, phase: "simulation" });
    await expect(promise).rejects.toBeInstanceOf(SimulationStateConflict);
    await expect(promise).rejects.toMatchObject({ attempt: current ?? null, journeyVersion: 8 });
  });
});

describe("a call left open by a server that died", () => {
  const abandoned = { id: "dead-attempt", related_session_id: attempt.id, expires_at: minutesAgo(5) };
  const names = () => rpc.mock.calls.map(([name]) => name);
  // The first answer to each function is the refusal; what comes after the release works.
  const refuseOnce = (fn: string, refusal: object, success: object) => {
    let refused = false;
    rpc.mockImplementation(async (name: string) => {
      if (name === "sync_simulation_clock") return { data: { attempt, journey: buildJourney() }, error: null };
      if (name !== fn) return { data: null, error: null };
      if (refused) return { data: success, error: null };
      refused = true;
      return { data: refusal, error: null };
    });
  };
  const replay = { kind: "replay", result: buildTurnResult(request.requestId) };

  it.each(["state-conflict", "ai-usage-pending"])("is released, and the message goes through, when the reservation answers %s", async (code) => {
    from.mockReturnValue(openAttemptQuery(abandoned));
    refuseOnce("reserve_simulation_turn", { kind: "rejected", code, limit: null, used: 0, attempt }, replay);
    expect(await reserve()).toEqual(replay);
    expect(names()).toEqual(["reserve_simulation_turn", "cancel_uninvoked_ai_attempt", "sync_simulation_clock", "reserve_simulation_turn"]);
    expect(rpc.mock.calls[1][1]).toEqual({ p_tenant_id: actor.tenant.id, p_user_id: actor.user.id, p_attempt_id: abandoned.id });
    expect(rpc.mock.calls[2][1]).toEqual({ p_tenant_id: actor.tenant.id, p_user_id: actor.user.id, p_session_id: attempt.id });
  });
  it("lets the player restart the conversation", async () => {
    from.mockReturnValue(openAttemptQuery(abandoned));
    refuseOnce("start_simulation_attempt", { code: "state-conflict", attempt }, { attempt });
    expect(await restartSimulationAttempt(actor, { requestId: request.requestId, sessionId: attempt.id, expectedJourneyVersion: 0, expectedStateVersion: 0, phase: "simulation" })).toEqual(attempt);
  });
  it("is released when the player updates the conversation", async () => {
    from.mockReturnValue(openAttemptQuery(abandoned));
    refuseOnce("none", {}, {});
    await syncSimulationClock(actor, { sessionId: attempt.id });
    expect(names()[0]).toBe("cancel_uninvoked_ai_attempt");
  });
  it.each([["the call may still be running", openAttemptQuery({ ...abandoned, expires_at: minutesAgo(0) })], ["there is no open call", openAttemptQuery(null)]])("keeps the refusal, without a second try, when %s", async (_name, query) => {
    from.mockReturnValue(query);
    refuseOnce("reserve_simulation_turn", { kind: "rejected", code: "state-conflict", attempt }, replay);
    await expect(reserve()).rejects.toBeInstanceOf(SimulationStateConflict);
    expect(names()).toEqual(["reserve_simulation_turn"]);
  });
  it("keeps the refusal when the release itself fails", async () => {
    from.mockImplementation(() => { throw new Error("offline"); });
    refuseOnce("reserve_simulation_turn", { kind: "rejected", code: "state-conflict", attempt }, replay);
    await expect(reserve()).rejects.toBeInstanceOf(SimulationStateConflict);
  });
  it("does not look for one when the player ran out of tokens", async () => {
    refuseOnce("reserve_simulation_turn", { kind: "rejected", code: "ai-limit-reached", limit: 1, used: 1 }, replay);
    await expect(reserve()).rejects.toMatchObject({ code: "ai-limit-reached" });
    expect(from).not.toHaveBeenCalled();
  });
});
