import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import type { TestFixture } from "./fixtures";
const timestamp = "2024-01-15T12:00:00Z";
export async function seedAnalyticsFixture(fixture: TestFixture) {
  const user = fixture.users[1];
  const sessions = [randomUUID(), randomUUID(), randomUUID()];
  const rows = sessions.map((id, index) => ({ id, tenant_id: user.tenantId, user_id: user.id, level_id: 5,
    schema_version: index === 2 ? 1 : 2, phase: index === 2 ? "simulation" : "boss",
    status: index === 1 ? "game_over" : "completed", patience_current: [80, 20, 50][index],
    started_at: "2023-12-31T12:00:00Z", completed_at: timestamp }));
  // Respect the boss-entry trigger: create a journey and its preceding simulation win first.
  expect((await fixture.admin.from("user_journey").upsert({ tenant_id: user.tenantId, user_id: user.id,
    current_level: 0, phase: "briefing", completed_levels: [], boss_fights_unlocked: {},
  }, { onConflict: "tenant_id,user_id" })).error).toBeNull();
  expect((await fixture.admin.from("user_journey").update({ current_level: 5, phase: "boss",
    boss_fights_unlocked: { 5: true }, recovery_wins_needed: 0,
  }).eq("tenant_id", user.tenantId).eq("user_id", user.id)).error).toBeNull();
  expect((await fixture.admin.from("simulation_sessions").insert(rows[2])).error).toBeNull();
  expect((await fixture.admin.from("simulation_sessions").insert(rows.slice(0, 2))).error).toBeNull();
  const turns = sessions.slice(0, 2).map((session_id) => ({ id: randomUUID(), session_id, user_id: user.id, tenant_id: user.tenantId,
    request_id: randomUUID(), ordinal: 1, payload_hash: "synthetic", status: "committed", message: "synthetic",
    response: "synthetic", evaluation: {}, result: {}, rule_version: "pedagogy-v2", committed_at: timestamp }));
  expect((await fixture.admin.from("simulation_turns").insert(turns)).error).toBeNull();
  const events = Array.from({ length: 602 }, (_, index) => {
    const side = index % 2;
    return { tenant_id: user.tenantId, user_id: user.id, session_id: sessions[side], created_at: timestamp,
      xapi_statement: { actor: {}, verb: { id: "evaluated-turn" }, object: {}, context: {}, result: {
        success: side === 0, extensions: { sessionId: sessions[side], turnId: turns[side].id, levelId: 5,
          ruleVersion: "pedagogy-v2", applicableCriteria: ["n5.handoff-complete"], technique: "fechamento",
          failureCodes: side ? ["missing:n5.handoff-complete"] : [], terminalOutcome: side ? "lost" : "won" } } } };
  });
  expect((await fixture.admin.from("telemetry_xapi").insert(events)).error).toBeNull();
  const usages = Array.from({ length: 601 }, (_, index) => ({ tenant_id: user.tenantId, user_id: user.id, related_session_id: sessions[index % 2],
    provider: index % 2 ? "synthetic-a" : "synthetic-b", model: "synthetic", prompt_tokens: 20, completion_tokens: 10,
    estimated_cost_usd: 0.001, ttfb_ms: 200, created_at: timestamp }));
  expect((await fixture.admin.from("ai_usage").insert(usages)).error).toBeNull();
  expect((await fixture.admin.from("ai_usage").insert([
    { tenant_id: user.tenantId, user_id: user.id, related_session_id: sessions[0], provider: "synthetic", model: "unknown-cost", prompt_tokens: 0, completion_tokens: 0, estimated_cost_usd: null, created_at: timestamp },
    { tenant_id: user.tenantId, user_id: user.id, provider: "accounting-marker", model: "marker", prompt_tokens: 0, completion_tokens: 0, estimated_cost_usd: 0, created_at: timestamp },
    { tenant_id: fixture.users[2].tenantId, user_id: fixture.users[2].id, provider: "synthetic", model: "other-tenant", prompt_tokens: 999, completion_tokens: 0, estimated_cost_usd: 0, created_at: timestamp },
    { tenant_id: user.tenantId, user_id: user.id, provider: "synthetic", model: "exclusive-end", prompt_tokens: 999, completion_tokens: 0, estimated_cost_usd: 0, created_at: "2024-02-01T03:00:00Z" },
  ])).error).toBeNull();
}
