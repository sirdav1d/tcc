import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, type TestFixture } from "../support/fixtures";
import { arenaRpc } from "../support/arena-rpc";

let fixture: TestFixture;
type User = TestFixture["users"][number];
test.describe("personal AI accounting invariants", () => {
  test.beforeEach(async () => { fixture = await createIsolatedFixture(); });
  test.afterEach(async () => { if (fixture) await cleanupIsolatedFixture(fixture); });

  test("identical concurrent settlement writes once and conflicting replay preserves usage", async () => {
    const user = fixture.users[0];
    const attempt = admission(user);
    expect(await rpc("admit_ai_attempt", attempt)).toMatchObject({ admitted: true });
    const payload = settlement(user, attempt.p_attempt_id);
    await Promise.all([rpc("settle_ai_attempt", payload), rpc("settle_ai_attempt", payload)]);
    const conflict = await fixture.admin.rpc("settle_ai_attempt", { ...payload, p_completion_tokens: 61 });
    expect(conflict.error).not.toBeNull();
    const rows = await fixture.admin.from("ai_usage").select("id,prompt_tokens,completion_tokens,estimated_cost_usd")
      .eq("user_id", user.id);
    expect(rows.error).toBeNull();
    expect(rows.data).toEqual([{ id: attempt.p_attempt_id, prompt_tokens: 40, completion_tokens: 60, estimated_cost_usd: null }]);
  });

  test("expired usage stays pending across months and late settlement belongs to original admission", async () => {
    const user = fixture.users[0];
    const attempt = admission(user);
    await rpc("admit_ai_attempt", attempt);
    const historicalStart = "2000-03-01T02:59:59.000Z";
    const moved = await fixture.admin.from("ai_generation_attempts")
      .update({ started_at: historicalStart, expires_at: "2000-03-01T03:00:00.000Z" }).eq("id", attempt.p_attempt_id);
    expect(moved.error).toBeNull();
    expect(await rpc("admit_ai_attempt", admission(user))).toMatchObject({ admitted: false, code: "ai-usage-pending", used: 0 });
    await rpc("settle_ai_attempt", settlement(user, attempt.p_attempt_id));
    const usage = await fixture.admin.from("ai_usage").select("created_at,prompt_tokens,completion_tokens")
      .eq("id", attempt.p_attempt_id).single();
    expect(usage.error).toBeNull();
    expect(new Date(usage.data!.created_at).toISOString()).toBe(historicalStart);
    expect(usage.data).toMatchObject({ prompt_tokens: 40, completion_tokens: 60 });
    const next = admission(user);
    expect(await rpc("admit_ai_attempt", next)).toMatchObject({ admitted: true, used: 0 });
    await rpc("cancel_uninvoked_ai_attempt", ownership(user, next.p_attempt_id));
  });

  test("two same-user reservations serialize while another user remains independent", async () => {
    const user = fixture.users[0];
    const attempts = [admission(user), admission(user), admission(fixture.users[1])];
    const results = await Promise.all(attempts.map((attempt) => rpc("admit_ai_attempt", attempt)));
    expect(results.slice(0, 2).filter((result) => result.admitted)).toHaveLength(1);
    expect(results[2]).toMatchObject({ admitted: true });
    const pending = await fixture.admin.from("ai_generation_attempts").select("id,user_id")
      .in("user_id", [user.id, fixture.users[1].id]).eq("state", "active");
    expect(pending.error).toBeNull();
    expect(pending.data).toHaveLength(2);
    expect(new Set(pending.data!.map((row) => row.user_id)).size).toBe(2);
  });

  test("limit boundaries and a concurrent limit change preserve admission and actual usage", async () => {
    const user = fixture.users[0];
    const first = admission(user);
    await rpc("admit_ai_attempt", first);
    await rpc("settle_ai_attempt", settlement(user, first.p_attempt_id));
    for (const limit of [0, 99, 100]) {
      await rpc("update_personal_ai_limit", { ...identity(user), p_limit: limit });
      expect(await rpc("admit_ai_attempt", admission(user))).toMatchObject({ admitted: false, code: "ai-limit-reached", used: 100 });
    }
    await rpc("update_personal_ai_limit", { ...identity(user), p_limit: 101 });
    const crossing = admission(user);
    expect(await rpc("admit_ai_attempt", crossing)).toMatchObject({ admitted: true });
    await rpc("settle_ai_attempt", settlement(user, crossing.p_attempt_id));
    expect(await rpc("admit_ai_attempt", admission(user))).toMatchObject({ admitted: false, used: 200 });
    await rpc("update_personal_ai_limit", { ...identity(user), p_limit: null });
    const racing = admission(user);
    const [decision] = await Promise.all([
      rpc("admit_ai_attempt", racing), rpc("update_personal_ai_limit", { ...identity(user), p_limit: 0 }),
    ]);
    if (decision.admitted) await rpc("cancel_uninvoked_ai_attempt", ownership(user, racing.p_attempt_id));
    expect(await rpc("admit_ai_attempt", admission(user))).toMatchObject({ admitted: false, code: "ai-limit-reached", limit: 0, used: 200 });
    const usage = await fixture.admin.from("ai_usage").select("prompt_tokens,completion_tokens").eq("user_id", user.id);
    expect(usage.error).toBeNull();
    expect(usage.data).toHaveLength(2);
  });

  test("uninvoked cancellation creates no usage and cancellation cannot erase settled usage", async () => {
    const user = fixture.users[0];
    const uninvoked = admission(user);
    await rpc("admit_ai_attempt", uninvoked);
    await rpc("cancel_uninvoked_ai_attempt", ownership(user, uninvoked.p_attempt_id));
    expect((await fixture.admin.rpc("settle_ai_attempt", settlement(user, uninvoked.p_attempt_id))).error).not.toBeNull();
    const invoked = admission(user);
    expect(await rpc("admit_ai_attempt", invoked)).toMatchObject({ admitted: true });
    await rpc("mark_ai_attempt_uncertain", ownership(user, invoked.p_attempt_id));
    expect(await rpc("admit_ai_attempt", admission(user))).toMatchObject({ admitted: false, code: "ai-usage-pending" });
    await rpc("settle_ai_attempt", settlement(user, invoked.p_attempt_id));
    await rpc("cancel_uninvoked_ai_attempt", ownership(user, invoked.p_attempt_id));
    const usage = await fixture.admin.from("ai_usage").select("id").eq("user_id", user.id);
    expect(usage.error).toBeNull();
    expect(usage.data).toEqual([{ id: invoked.p_attempt_id }]);
    const state = await fixture.admin.from("ai_generation_attempts").select("state").eq("id", invoked.p_attempt_id).single();
    expect(state.error).toBeNull();
    expect(state.data).toEqual({ state: "settled" });
  });
});

function identity(user: User) { return { p_user_id: user.id, p_tenant_id: user.tenantId }; }
function ownership(user: User, attemptId: string) { return { ...identity(user), p_attempt_id: attemptId }; }
function admission(user: User) {
  return { ...ownership(user, randomUUID()), p_model: "groq/synthetic-accounting", p_activity: "tenant-configuration",
    p_session_id: null, p_lease_ms: 60000 };
}
function settlement(user: User, attemptId: string) {
  return { ...ownership(user, attemptId), p_prompt_tokens: 40, p_completion_tokens: 60,
    p_estimated_cost_usd: null, p_duration_ms: 20, p_ttfb_ms: 5 };
}
function rpc(name: string, input: Record<string, unknown>) { return arenaRpc(fixture, name, input); }
