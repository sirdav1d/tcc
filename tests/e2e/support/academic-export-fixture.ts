import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import type { TestFixture } from "./fixtures";
export async function seedAcademicExportFixture(fixture: TestFixture) {
  const user = fixture.users[1];
  const at = "2024-01-15T12:00:00Z";
  const sessions = [randomUUID(), randomUUID()];
  expect((await fixture.admin.from("simulation_sessions").insert(sessions.map((id, index) => ({
    id, tenant_id: user.tenantId, user_id: user.id, level_id: 0, phase: "simulation", status: "completed",
    schema_version: index + 1, started_at: at, completed_at: at, patience_current: 80,
  })))).error).toBeNull();
  const events = Array.from({ length: 2001 }, (_, index) => ({ id: randomUUID(), tenant_id: user.tenantId, user_id: user.id,
    session_id: sessions[index % 2], created_at: at, xapi_statement: { actor: { email: "private@example.com" }, object: {}, verb: { id: "synthetic-export" },
      message: "PRIVATE MESSAGE", context: { extensions: { tenantId: fixture.users[2].tenantId, userId: fixture.users[2].id } },
      result: { success: true, response: "PRIVATE RESPONSE", extensions: { ...(index % 2 ? { ruleVersion: "pedagogy-v2" } : {}),
        technique: "ação,\"aspas\"\nlinha", patience: 0, estimatedCostUsd: null, failureCodes: [],
        email: "private@example.com", apiKey: "PRIVATE KEY", message: "PRIVATE MESSAGE", free: { secret: "PRIVATE NESTED" } } } } }));
  const usage = Array.from({ length: 2001 }, (_, index) => ({ id: randomUUID(), tenant_id: user.tenantId, user_id: user.id,
    related_session_id: index % 2 ? sessions[1] : null, session_id: index % 2 ? null : sessions[0],
    provider: "synthetic-export", model: index % 2 ? "=formula" : "ação,\"aspas\"\nlinha", prompt_tokens: 2, completion_tokens: 1,
    estimated_cost_usd: index === 0 ? null : 0, created_at: at }));
  // ai_usage.session_id has a historical unique constraint; keep a single v1 row.
  usage.forEach((row, index) => { if (index > 0 && !row.related_session_id) row.session_id = null; });
  for (let offset = 0; offset < events.length; offset += 500) {
    expect((await fixture.admin.from("telemetry_xapi").insert(events.slice(offset, offset + 500))).error).toBeNull();
    expect((await fixture.admin.from("ai_usage").insert(usage.slice(offset, offset + 500))).error).toBeNull();
  }
  expect((await fixture.admin.from("ai_usage").insert([
    { tenant_id: user.tenantId, user_id: user.id, provider: "accounting-marker", model: "marker", prompt_tokens: 0, completion_tokens: 0, estimated_cost_usd: 0, created_at: at },
    { tenant_id: fixture.users[2].tenantId, user_id: fixture.users[2].id, provider: "synthetic", model: "foreign", prompt_tokens: 999, completion_tokens: 0, estimated_cost_usd: 0, created_at: at },
    { tenant_id: user.tenantId, user_id: user.id, provider: "synthetic", model: "boundary", prompt_tokens: 999, completion_tokens: 0, estimated_cost_usd: 0, created_at: "2024-02-01T03:00:00Z" },
  ])).error).toBeNull();
  expect((await fixture.admin.from("tam_responses").insert({ tenant_id: user.tenantId, user_id: user.id, perceived_usefulness: 5,
    perceived_ease_of_use: 4, behavioral_intention: 5, comments: null, created_at: at })).error).toBeNull();
  return { events, usage, sessions };
}
