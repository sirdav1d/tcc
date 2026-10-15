import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { test, expect } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, testEnvironment, type TestFixture } from "../support/fixtures";

type FixtureUser = TestFixture["users"][number];
let fixture: TestFixture;

test.describe("session ownership", () => {
  test.beforeAll(async () => { fixture = await createIsolatedFixture(); });
  test.afterAll(async () => { if (fixture) await cleanupIsolatedFixture(fixture); });

  for (const index of [1, 2]) {
    test(`rejects ${index === 1 ? "same-tenant" : "cross-tenant"} takeover before any effects`, async () => {
      const owner = fixture.users[0];
      const attacker = fixture.users[index];
      const id = await seedSession(owner);
      const before = await snapshot(id);
      const result = await ensure(attacker, id);
      expect(result.error?.message).toBe("Invalid session");
      expect(await snapshot(id)).toEqual(before);
    });
  }

  test("preserves active state during repeated preparation and a later CRM transaction failure", async () => {
    const owner = fixture.users[0];
    const id = await seedSession(owner);
    const before = await snapshot(id);
    expect((await ensure(owner, id)).error).toBeNull();
    expect(await snapshot(id)).toEqual(before);
    // Missing xAPI fields fail after the legacy RPC has attempted its UPDATE.
    const failed = await fixture.admin.rpc("record_crm_field_event", {
      p_tenant_id: owner.tenantId, p_user_id: owner.id, p_session_id: id,
      p_session: { crm_state: { pain: "Injected" }, patience_current: 99 }, p_telemetry: [{}],
    });
    expect(failed.error).not.toBeNull();
    expect(await snapshot(id)).toEqual(before);
  });

  test("rejects completed sessions without reopening them", async () => {
    const owner = fixture.users[0];
    const id = await seedSession(owner);
    const completed = await fixture.admin.from("simulation_sessions").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", id);
    expect(completed.error).toBeNull();
    const before = await snapshot(id);
    expect((await ensure(owner, id)).error?.message).toBe("Invalid session");
    expect(await snapshot(id)).toEqual(before);
  });

  test("exactly one competing actor owns a shared fresh UUID", async () => {
    const id = randomUUID();
    const actors = [fixture.users[0], fixture.users[1]];
    const results = await Promise.all(actors.map((actor) => ensure(actor, id)));
    expect(results.filter((result) => result.error === null)).toHaveLength(1);
    const winner = actors[results.findIndex((result) => result.error === null)];
    const loser = actors.find((actor) => actor.id !== winner.id)!;
    const before = await snapshot(id);
    expect(before.session).toMatchObject({ user_id: winner.id, tenant_id: winner.tenantId });
    expect((await ensure(loser, id)).error?.message).toBe("Invalid session");
    expect(await snapshot(id)).toEqual(before);
  });

  test("direct privileged updates cannot reassign owner or tenant", async () => {
    const id = await seedSession(fixture.users[0]);
    const before = await snapshot(id);
    for (const replacement of [fixture.users[1], fixture.users[2]]) {
      const result = await fixture.admin.from("simulation_sessions").update({ user_id: replacement.id, tenant_id: replacement.tenantId }).eq("id", id);
      expect(result.error?.message).toBe("Invalid session");
      expect(await snapshot(id)).toEqual(before);
    }
  });

  test("authenticated and anonymous clients cannot invoke the service RPC", async () => {
    const owner = fixture.users[0];
    const env = testEnvironment();
    const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const id = randomUUID();
    for (const client of [owner.client, anon]) {
      const result = await client.rpc("ensure_owned_simulation_session", parameters(owner, id));
      expect(result.error).not.toBeNull();
    }
    const row = await fixture.admin.from("simulation_sessions").select("id").eq("id", id);
    expect(row.error).toBeNull();
    expect(row.data).toEqual([]);
  });
});

function parameters(user: FixtureUser, id: string) {
  return {
    p_session_id: id, p_user_id: user.id, p_tenant_id: user.tenantId,
    p_level_id: 4, p_phase: "simulation", p_current_patience: 99,
    p_crm_state: { pain: "Injected" }, p_attempt_seed: "injected", p_persona_context: { name: "Injected" },
  };
}
function ensure(user: FixtureUser, id: string) {
  return fixture.admin.rpc("ensure_owned_simulation_session", parameters(user, id));
}
async function seedSession(user: FixtureUser) {
  const id = randomUUID();
  const session = await fixture.admin.from("simulation_sessions").insert({
    id, tenant_id: user.tenantId, user_id: user.id, level_id: 4, phase: "simulation",
    patience_start: 70, patience_current: 31, crm_state: { pain: "Original" },
    attempt_seed: "original", persona_context: { name: "Original" },
  });
  expect(session.error).toBeNull();
  const results = await Promise.all([
    fixture.admin.from("telemetry_xapi").insert({ tenant_id: user.tenantId, user_id: user.id, session_id: id,
      xapi_statement: { actor: {}, verb: {}, object: {}, context: {} } }),
    fixture.admin.from("ai_usage").insert({ tenant_id: user.tenantId, user_id: user.id,
      session_id: null, related_session_id: id, provider: "test", model: "ownership-fixture", prompt_tokens: 2, completion_tokens: 3 }),
  ]);
  for (const result of results) expect(result.error).toBeNull();
  return id;
}
async function snapshot(id: string) {
  const [session, telemetry, usage] = await Promise.all([
    fixture.admin.from("simulation_sessions").select("*").eq("id", id).single(),
    fixture.admin.from("telemetry_xapi").select("*").eq("session_id", id).order("id"),
    fixture.admin.from("ai_usage").select("*").or(`session_id.eq.${id},related_session_id.eq.${id}`).order("id"),
  ]);
  for (const result of [session, telemetry, usage]) expect(result.error).toBeNull();
  return { session: session.data, telemetry: telemetry.data, usage: usage.data };
}
