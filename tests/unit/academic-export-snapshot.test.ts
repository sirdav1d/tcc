import { afterEach, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import { academicEvidenceToCsv } from "@/helpers/academic/export";
import { assembleAcademicEvidence } from "@/helpers/academic/snapshot";
import { mapAnalyticsSourceRows } from "@/helpers/analytics/source-rows";
import type {
  AcademicExportItem,
  AcademicExportSnapshot,
} from "@/types/academic-export";
const actor = { user: demoUsers[0], tenant: demoTenant, supabaseUserId: demoUsers[0].id, demoMode: false };
afterEach(() => { vi.resetModules(); vi.doUnmock("@/lib/supabase/admin-client"); vi.doUnmock("@/lib/supabase/clients"); });
const completeSnapshot: AcademicExportSnapshot = {
  exportId: "snapshot-complete",
  snapshotAt: "2026-01-01T00:00:00.000Z",
  schemaVersion: "academic-v2",
  totals: {
    telemetry: 1,
    aiUsage: 1,
    sessions: 1,
    journeys: 1,
    rows: 4,
    tokens: 5,
  },
};
const completeItems: AcademicExportItem[] = [
  { ordinal: 1, source: "telemetry", data: {
    id: "event-1", tenant_id: "tenant-1", user_id: "user-1", session_id: "session-1",
    xapi_statement: { verb: { id: "evaluated-turn" } }, created_at: "2026-01-01T00:00:00.000Z",
  } },
  { ordinal: 2, source: "aiUsage", data: {
    id: "usage-1", session_id: "session-1", related_session_id: "session-1", evidence_version: "session-link-v2", provider: "groq", model: "m",
    prompt_tokens: 3, completion_tokens: 2, estimated_cost_usd: 0, ttfb_ms: 100,
  } },
  { ordinal: 3, source: "sessions", data: {
    id: "session-1", user_id: "user-1", level_id: 1, phase: "simulation", status: "completed",
    active_elapsed_ms: 75000, attempt_seed: "seed", persona_context: {}, lead_opening: "Oi, como posso ajudar?",
    completed_at: "2026-01-01T00:00:00.000Z", started_at: "2026-01-01T00:00:00.000Z",
  } },
  { ordinal: 4, source: "journeys", data: {
    user_id: "user-1", current_level: 1, completed_levels: [0],
  } },

];
it("assembles every academic source only after totals and token accounting agree", () => {
  const evidence = assembleAcademicEvidence("tenant-1", completeSnapshot, completeItems);
  expect(evidence).toMatchObject({
    tenantId: "tenant-1",
    generatedAt: completeSnapshot.snapshotAt,
    snapshotAt: completeSnapshot.snapshotAt,
    schemaVersion: "academic-v2",
  });
  expect({
    telemetry: evidence.telemetry.length,
    aiUsage: evidence.aiUsage.length,
    sessions: evidence.sessions.length,
    journeys: evidence.journeys.length,
  }).toEqual({ telemetry: 1, aiUsage: 1, sessions: 1, journeys: 1 });
  expect(evidence.sessions[0]).toMatchObject({ leadOpening: "Oi, como posso ajudar?" });
  expect(evidence.aiUsage[0]).toMatchObject({ sessionId: "session-1", relatedSessionId: "session-1", evidenceVersion: "session-link-v2" });
});
it("rejects per-source, row-total and token-total inconsistencies", () => {
  expect(() => assembleAcademicEvidence("tenant-1", {
    ...completeSnapshot,
    totals: { ...completeSnapshot.totals, telemetry: 2 },
  }, completeItems)).toThrow("Incomplete academic export");
  expect(() => assembleAcademicEvidence("tenant-1", {
    ...completeSnapshot,
    totals: { ...completeSnapshot.totals, rows: 6 },
  }, completeItems)).toThrow("Incomplete academic export");
  expect(() => assembleAcademicEvidence("tenant-1", {
    ...completeSnapshot,
    totals: { ...completeSnapshot.totals, tokens: 6 },
  }, completeItems)).toThrow("Incomplete academic export");
});
it("rejects an item with an unsupported source discriminator", () => {
  const invalid = {
    ordinal: 1,
    source: "credentials",
    data: {},
  } as unknown as AcademicExportItem;
  expect(() => assembleAcademicEvidence("tenant-1", completeSnapshot, [invalid])).toThrow(
    "Invalid academic export source",
  );
});
it("exports authoritative ownership and only authorized raw academic fields from a forged historical statement", () => {
  const rows = mapAnalyticsSourceRows({ aiUsage: [], journeys: [], sessions: [], telemetry: [{
    id: "event", tenant_id: "owned-tenant", user_id: "owned-user", session_id: "owned-session", created_at: "2026-01-01",
    xapi_statement: { actor: { id: "foreign-user", email: "secret@example.com" }, message: "PRIVATE MESSAGE",
      verb: { id: "evaluated-turn", display: "PRIVATE DISPLAY" }, object: { id: "scenario-1", definition: { description: "PRIVATE DESCRIPTION" } },
      context: { extensions: { tenantId: "foreign-tenant", userId: "foreign-user", sessionId: "foreign-session", levelId: 3 } },
      result: { success: false, response: "PRIVATE RESPONSE", score: { raw: 0 }, extensions: {
        technique: "ação,\"aspas\"\nlinha", messageCount: 0, estimatedCostUsd: null, ruleVersion: "pedagogy-v2",
        failureCodes: ["missing:n3.acknowledged"], applicableCriteria: [{ secret: "PRIVATE NESTED" }], message: "PRIVATE MESSAGE", response: "PRIVATE RESPONSE",
        email: "secret@example.com", apiKey: "PRIVATE KEY", free: { secret: "PRIVATE NESTED" },
      } } },
  }] });
  const evidence = { ...rows, tenantId: "owned-tenant", generatedAt: "2026-01-01" };
  const json = JSON.stringify(evidence);
  const csv = academicEvidenceToCsv(evidence);
  expect(json).not.toMatch(/foreign-|PRIVATE|secret@example/);
  expect(csv).not.toMatch(/foreign-|PRIVATE|secret@example/);
  expect(csv).toContain("owned-tenant,owned-user,owned-session");
  expect(rows.telemetry[0].xapiStatement).toMatchObject({ actor: { id: "owned-user" },
    context: { extensions: { tenantId: "owned-tenant", userId: "owned-user", sessionId: "owned-session", levelId: 3 } },
    result: { score: { raw: 0 }, extensions: { technique: "ação,\"aspas\"\nlinha", messageCount: 0, estimatedCostUsd: null, ruleVersion: "pedagogy-v2", failureCodes: ["missing:n3.acknowledged"] } } });
  // Direct CSV consumers also cannot replace authoritative row attribution.
  const raw = { ...rows.telemetry[0], xapiStatement: { context: { extensions: { tenantId: "foreign-tenant", userId: "foreign-user", sessionId: "foreign-session" } } } };
  expect(academicEvidenceToCsv({ ...evidence, telemetry: [raw] })).toContain("owned-tenant,owned-user,owned-session");
});
it("exports message count, active time and persona disc without patience columns", () => {
  const snapshot = { ...completeSnapshot, totals: { ...completeSnapshot.totals, telemetry: 1, aiUsage: 0, sessions: 1, journeys: 0, rows: 2, tokens: 0 } };
  const evidence = assembleAcademicEvidence("tenant-1", snapshot, [
    { ordinal: 1, source: "telemetry", data: {
      id: "event-1", tenant_id: "tenant-1", user_id: "user-1", session_id: "session-1", created_at: "2026-01-01T00:00:00.000Z",
      xapi_statement: { verb: { id: "evaluated-turn" }, result: { extensions: {
        messageCount: 3, activeElapsedMs: 61000, personaDisc: "C", patience: 40, patienceDelta: -5, initialPatience: 100,
      } } },
    } },
    { ordinal: 2, source: "sessions", data: {
      id: "session-1", user_id: "user-1", level_id: 2, phase: "simulation", status: "completed", active_elapsed_ms: 125000,
      attempt_seed: "seed", persona_context: { persona: { name: "Rafael Lima", mood: "curioso", disc: "C" } },
      completed_at: "2026-01-01T00:02:05.000Z", started_at: "2026-01-01T00:00:00.000Z",
    } },
  ]);
  const [header, ...rows] = academicEvidenceToCsv(evidence).trimEnd().split("\n");
  const columns = header.split(",");
  const cell = (row: string, column: string) => row.split(",")[columns.indexOf(column)];

  expect(evidence.telemetry[0].xapiStatement).toMatchObject({ result: { extensions: { messageCount: 3, activeElapsedMs: 61000, personaDisc: "C" } } });
  expect(evidence.sessions[0]).toMatchObject({ activeElapsedMs: 125000 });
  expect(JSON.stringify(evidence)).not.toMatch(/patience/i);
  expect(columns.filter((column) => /patience/i.test(column))).toEqual([]);
  expect(rows.map((row) => [cell(row, "message_count"), cell(row, "active_elapsed_ms"), cell(row, "persona_disc")])).toEqual([
    ["3", "61000", "C"], ["", "125000", "C"],
  ]);
});
it("neutralizes spreadsheet formulas while preserving the raw JSON value", () => {
  const input = { tenantId: "tenant", generatedAt: "2026-01-01", telemetry: [], sessions: [], journeys: [],
    aiUsage: [{ sessionId: null, provider: "\t=HYPERLINK(\"evil\")", model: "ação,\"x\"\nlinha", promptTokens: 0, completionTokens: 0, estimatedCostUsd: null, ttfbMs: null }] };
  expect(academicEvidenceToCsv(input)).toContain("'\t=HYPERLINK");
  expect(academicEvidenceToCsv(input)).toContain('"ação,""x""\nlinha"');
  expect(input.aiUsage[0].provider).toBe('\t=HYPERLINK("evil")');
});
function mockRpc(mode: "complete" | "interrupted" | "duplicate" | "tokens" = "complete") {
  const records = Array.from({ length: 501 }, (_, i) => ({ ordinal: i + 1, source: "aiUsage", data: { id: `usage-${i}`, session_id: null, related_session_id: "session-v2", provider: "synthetic", model: "model", prompt_tokens: 2, completion_tokens: 1, estimated_cost_usd: i ? 0 : null, ttfb_ms: null } }));
  const released: string[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "create_academic_export_snapshot") return { error: null, data: { exportId: "snapshot", snapshotAt: "2026-01-01", schemaVersion: "academic-v2", totals: { telemetry: 0, aiUsage: 501, journeys: 0, sessions: 0, rows: 501, tokens: mode === "tokens" ? 999 : 1503 } } };
    if (name === "release_academic_export_snapshot") { released.push(String(args.p_export_id)); return { error: null, data: true }; }
    if (args.p_after_ordinal && mode === "interrupted") return { error: { message: "interrupted" }, data: null };
    const offset = Number(args.p_after_ordinal);
    return { error: null, data: { items: mode === "duplicate" && offset ? records.slice(0, 1) : records.slice(offset, offset + 500), nextCursor: offset ? null : 500 } };
  });
  vi.doMock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc }) }));
  vi.doMock("@/lib/supabase/clients", () => ({ hasSupabasePublicEnv: () => true }));
  return { released, rpc };
}
it("assembles every page, preserves provenance and verifies token totals before release", async () => {
  const { released, rpc } = mockRpc();
  const { getAcademicEvidenceForActor } = await import("@/lib/supabase/analytics-store");
  const result = await getAcademicEvidenceForActor(actor);
  expect(result.aiUsage).toHaveLength(501);
  expect(new Set(result.aiUsage.map(row => row.id)).size).toBe(501);
  expect(result.aiUsage[0]).toMatchObject({ sessionId: "session-v2", estimatedCostUsd: null });
  expect(result).toMatchObject({ schemaVersion: "academic-v2", totals: { rows: 501, tokens: 1503 } });
  expect(released).toEqual(["snapshot"]);
  expect(rpc).toHaveBeenCalledWith("read_academic_export_page", expect.objectContaining({ p_page_size: 500, p_after_ordinal: 500, p_tenant_id: actor.tenant.id, p_user_id: actor.user.id }));
});
it.each(["interrupted", "duplicate", "tokens"] as const)("rejects an incomplete or inconsistent download: %s", async mode => {
  const { released } = mockRpc(mode);
  const { getAcademicEvidenceForActor } = await import("@/lib/supabase/analytics-store");
  await expect(getAcademicEvidenceForActor(actor)).rejects.toThrow();
  expect(released).toEqual(["snapshot"]);
});
it("denies an SDR before creating a snapshot", async () => {
  const { rpc } = mockRpc();
  const { getAcademicEvidenceForActor } = await import("@/lib/supabase/analytics-store");
  await expect(getAcademicEvidenceForActor({ ...actor, user: { ...actor.user, role: "sdr" } })).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
});
