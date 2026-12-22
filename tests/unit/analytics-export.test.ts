import { afterEach, describe, expect, it, vi } from "vitest";
import { academicEvidenceToCsv } from "@/helpers/academic/export";
import { createTelemetryRecord, createXapiStatement } from "@/lib/telemetry/xapi";
import { buildAdminActor } from "./support/actors";

describe("academic analytics exports", () => {
  it("exports telemetry and AI usage as normalized CSV", () => {
    const statement = createXapiStatement({
      tenantId: "tenant-demo",
      userId: "user-demo",
      sessionId: "550e8400-e29b-41d4-a716-446655440000",
      actorName: "SDR Demo",
      verbId: "filled-crm-field",
      verbDisplay: "preencheu campo CRM",
      objectId: "crm-field-pain",
      objectName: "Campo CRM: Dor",
      levelId: 4,
      phase: "simulation",
      success: true,
      score: 1,
      extensions: {
        field: "pain",
        required: true,
        completed: true,
        valueLength: 22,
        rawValueStoredInTelemetry: false,
      },
    });
    const csv = academicEvidenceToCsv({
      tenantId: "tenant-demo",
      generatedAt: new Date("2026-06-27T00:00:00.000Z").toISOString(),
      telemetry: [
        createTelemetryRecord({
          tenantId: "tenant-demo",
          userId: "user-demo",
          sessionId: "550e8400-e29b-41d4-a716-446655440000",
          statement,
        }),
      ],
      aiUsage: [
        {
          sessionId: "550e8400-e29b-41d4-a716-446655440000",
          relatedSessionId: "550e8400-e29b-41d4-a716-446655440000",
          evidenceVersion: "session-link-v2",
          provider: "groq",
          model: "llama-3.3-70b-versatile",
          promptTokens: 120,
          completionTokens: 48,
          estimatedCostUsd: 0.018,
          ttfbMs: 120,
        },
      ],
      journeys: [],
      sessions: [],
    });

    expect(csv.split("\n")[0].split(",")).toEqual([
      "source_type", "tenant_id", "user_id", "session_id", "level_id", "phase",
      "event_id", "verb_id", "object_id", "success", "score", "technique", "message_count",
      "active_elapsed_ms", "ai_provider", "ai_model", "prompt_tokens", "completion_tokens",
      "total_tokens", "estimated_cost_usd", "ttfb_ms", "model_latency_ms", "crm_field",
      "crm_required", "attempt_seed", "persona_name", "persona_mood", "persona_disc", "boss_title", "lead_opening", "created_at",
      "source_id", "evidence_version", "provenance", "related_session_id",
    ]);
    expect(csv).toContain("telemetry_xapi");
    expect(csv).toContain("ai_usage");
    expect(csv).toContain("ai_provider,ai_model,prompt_tokens,completion_tokens,total_tokens");
    expect(csv).toContain("groq,llama-3.3-70b-versatile,120,48,168");
    const [header, ...rows] = csv.trimEnd().split("\n");
    const columns = header.split(",");
    const usageRow = rows.find((row) => row.startsWith("ai_usage,"))!;
    const cell = (column: string) => usageRow.split(",")[columns.indexOf(column)];
    expect([cell("related_session_id"), cell("estimated_cost_usd")]).toEqual([
      "550e8400-e29b-41d4-a716-446655440000", "0.018",
    ]);
    expect(csv).toContain("filled-crm-field");
    expect(csv).not.toContain("rawValue");
  });

  it("exports message count, active time and persona disc without patience columns", () => {
    const sessionId = "550e8400-e29b-41d4-a716-446655440000";
    const csv = academicEvidenceToCsv({
      tenantId: "tenant-demo",
      generatedAt: "2026-06-27T00:00:00.000Z",
      telemetry: [{
        id: "turn-event", tenantId: "tenant-demo", userId: "user-demo", sessionId,
        xapiStatement: { verb: { id: "evaluated-turn" }, result: { extensions: { messageCount: 4, activeElapsedMs: 93000, personaDisc: "I" } } },
        createdAt: "2026-06-27T00:00:00.000Z",
      }],
      aiUsage: [],
      journeys: [],
      sessions: [{
        id: sessionId, userId: "user-demo", levelId: 4, phase: "boss", status: "completed", activeElapsedMs: 318000,
        attemptSeed: "seed", personaContext: { persona: { name: "Ana Souza", mood: "apressado", disc: "S" } },
        leadOpening: "Oi, vocês montam computadores para empresas?",
        completedAt: "2026-06-27T00:10:00.000Z", startedAt: "2026-06-27T00:00:00.000Z",
      }],
    });
    const [header, ...rows] = csv.trimEnd().split("\n");
    const columns = header.split(",");
    const cell = (row: string, column: string) => row.split(",")[columns.indexOf(column)];
    const [turn, session] = rows;

    expect(columns).toEqual(expect.arrayContaining(["message_count", "active_elapsed_ms", "persona_disc"]));
    expect(columns.filter((column) => column.includes("patience"))).toEqual([]);
    expect([cell(turn, "message_count"), cell(turn, "active_elapsed_ms"), cell(turn, "persona_disc")]).toEqual(["4", "93000", "I"]);
    expect([cell(session, "message_count"), cell(session, "active_elapsed_ms"), cell(session, "persona_disc")]).toEqual(["", "318000", "S"]);
    expect(session).toContain('"Oi, vocês montam computadores para empresas?"');
  });

  it("flattens serializable persona context and safely ignores malformed session context", () => {
    const csv = academicEvidenceToCsv({
      tenantId: "tenant-demo",
      generatedAt: "2026-06-27T00:00:00.000Z",
      telemetry: [],
      aiUsage: [],
      journeys: [],
      sessions: [
        {
          userId: "user-demo",
          levelId: 2,
          phase: "boss",
          status: "completed",
          activeElapsedMs: 240000,
          attemptSeed: "session-seed",
          personaContext: {
            attemptSeed: "context-seed",
            persona: { name: "Maria", mood: "cética", disc: "D" },
            bossContext: { title: "Diretora Comercial" },
          },
          completedAt: "2026-06-27T00:00:00.000Z",
          startedAt: "2026-06-26T00:00:00.000Z",
        },
        {
          userId: "user-malformed",
          levelId: 1,
          phase: "simulation",
          status: "active",
          activeElapsedMs: 0,
          attemptSeed: null,
          personaContext: null,
          completedAt: null,
          startedAt: "2026-06-26T00:00:00.000Z",
        },
      ],
    });

    expect(csv).toContain("simulation_session,tenant-demo,user-demo,,2,boss");
    expect(csv).toContain("context-seed,Maria,cética,D,Diretora Comercial");
    expect(csv).toContain("simulation_session,tenant-demo,user-malformed,,1,simulation");
  });

  it("exports an empty academic dataset as a header-only CSV contract", () => {
    const csv = academicEvidenceToCsv({
      tenantId: "tenant-demo",
      generatedAt: "2026-06-27T00:00:00.000Z",
      telemetry: [],
      aiUsage: [],
      journeys: [],
      sessions: [],
    });

    expect(csv.trimEnd().split("\n")).toHaveLength(1);
    expect(csv.endsWith("\n")).toBe(true);
  });

  it("uses record fallbacks, preserves zero values and escapes CSV delimiters", () => {
    const csv = academicEvidenceToCsv({
      tenantId: "tenant-demo",
      generatedAt: "2026-06-27T00:00:00.000Z",
      telemetry: [
        {
          id: "event-1",
          tenantId: "tenant-fallback",
          userId: "user-fallback",
          sessionId: "session-fallback",
          xapiStatement: {
            verb: { id: "verb,\"quoted\"" },
            result: {
              success: false,
              score: { raw: 0 },
              extensions: {
                technique: 123,
                messageCount: 0,
                required: "not-a-boolean",
                attemptSeed: "seed-1",
              },
            },
          },
          createdAt: "2026-06-27T00:00:00.000Z",
        },
        {
          id: "event-without-result",
          tenantId: "tenant-fallback",
          userId: "user-fallback",
          sessionId: "session-fallback",
          xapiStatement: {},
          createdAt: "2026-06-28T00:00:00.000Z",
        },
      ],
      aiUsage: [
        {
          sessionId: null,
          provider: "openrouter",
          model: "openai/gpt-oss-20b:free",
          promptTokens: 0,
          completionTokens: 0,
          estimatedCostUsd: 0,
          ttfbMs: null,
        },
      ],
      journeys: [{ userId: "user-fallback", currentLevel: 0, completedLevels: [] }],
      sessions: [
        {
          userId: "user-fallback",
          levelId: 0,
          phase: "warmup",
          status: "active",
          activeElapsedMs: 0,
          attemptSeed: null,
          personaContext: {
            attemptSeed: 42,
            persona: { name: 42, mood: null },
            bossContext: { title: false },
          },
          completedAt: null,
          startedAt: "2026-06-27T00:00:00.000Z",
        },
      ],
    });

    expect(csv).toContain("tenant-fallback,user-fallback,session-fallback");
    expect(csv).toContain('"verb,""quoted"""');
    expect(csv).toContain("false,0");
    expect(csv).toContain(
      "telemetry_xapi,tenant-fallback,user-fallback,session-fallback,,,event-without-result"
    );
    expect(csv).toContain("ai_usage,tenant-demo,,,");
    expect(csv).toContain("simulation_session,tenant-demo,user-fallback,,0,warmup");
  });
});

describe("academic export route", () => {
  it("fails the request instead of delivering a partial file when snapshot download is interrupted", async () => {
    const { getAcademicEvidenceForActor } = mockAcademicExportRoute();
    getAcademicEvidenceForActor.mockRejectedValue(new Error("Incomplete academic export"));
    const { GET } = await import("@/app/api/admin/exports/academic/route");
    await expect(GET(new Request("https://app.test/api/admin/exports/academic?format=csv"))).rejects.toThrow("Incomplete academic export");
  });
  afterEach(() => {
    vi.doUnmock("@/lib/auth/route-guard");
    vi.doUnmock("@/lib/supabase/store");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("returns JSON evidence and passes validated date filters to the store", async () => {
    const { actor, evidence, getAcademicEvidenceForActor } = mockAcademicExportRoute();
    const { GET } = await import("@/app/api/admin/exports/academic/route");

    const response = await GET(
      new Request("https://app.test/api/admin/exports/academic?format=json&from=2026-06-01&to=2026-06-10")
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(payload).toMatchObject({ evidence, demoMode: actor.demoMode });
    expect(getAcademicEvidenceForActor).toHaveBeenCalledWith(actor, expect.objectContaining({
      from: "2026-06-01T03:00:00.000Z", toExclusive: "2026-06-11T03:00:00.000Z",
      query: "from=2026-06-01&to=2026-06-10",
    }));
  });

  it("returns a downloadable CSV evidence export", async () => {
    const { evidence } = mockAcademicExportRoute();
    const { GET } = await import("@/app/api/admin/exports/academic/route");

    const response = await GET(
      new Request("https://app.test/api/admin/exports/academic?format=csv&period=7d")
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("content-disposition")).toContain("attachment;");
    expect(await response.text()).toBe(academicEvidenceToCsv(evidence));
  });

  it.each([
    "https://app.test/api/admin/exports/academic?format=xml",
    "https://app.test/api/admin/exports/academic?period=12d",
    "https://app.test/api/admin/exports/academic?from=2026-02-31",
  ])(
    "rejects an invalid export query before reading the store: %s",
    async (url) => {
      const { getAcademicEvidenceForActor } = mockAcademicExportRoute();
      const { GET } = await import("@/app/api/admin/exports/academic/route");

      const response = await GET(new Request(url));

      expect(response.status).toBe(400);
      expect(getAcademicEvidenceForActor).not.toHaveBeenCalled();
    }
  );
});

function mockAcademicExportRoute() {
  const actor = buildAdminActor({ demoMode: true });
  const evidence = {
    tenantId: actor.tenant.id,
    generatedAt: "2026-06-27T00:00:00.000Z",
    telemetry: [],
    aiUsage: [],
    journeys: [],
    sessions: [],
  };
  const getAcademicEvidenceForActor = vi.fn().mockResolvedValue(evidence);

  vi.doMock("@/lib/auth/route-guard", () => ({
    requireRouteActor: vi.fn().mockResolvedValue(actor),
    authRouteErrorResponse: vi.fn(() => null),
  }));
  vi.doMock("@/lib/supabase/store", () => ({ getAcademicEvidenceForActor }));

  return { actor, evidence, getAcademicEvidenceForActor };
}
