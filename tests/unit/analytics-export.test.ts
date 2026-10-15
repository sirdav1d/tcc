import type { AnalyticsSources } from "@/types/analytics";
import { afterEach, describe, expect, it, vi } from "vitest";
import { academicEvidenceToCsv } from "@/helpers/academic/export";
import {
  buildLiveAnalyticsSnapshot,
  emptyAnalytics,
} from "@/helpers/analytics/snapshot";
import { createTelemetryRecord, createXapiStatement } from "@/lib/telemetry/xapi";
import { buildAdminActor } from "./support/actors";

describe("academic analytics exports", () => {
  it("does not infer competence gaps from a cleared CRM field", () => {
    const statement = createXapiStatement({
      tenantId: "tenant-demo",
      userId: "user-demo",
      sessionId: "550e8400-e29b-41d4-a716-446655440000",
      actorName: "SDR Demo",
      verbId: "cleared-crm-field",
      verbDisplay: "limpou campo CRM",
      objectId: "crm-field-authority",
      objectName: "Campo CRM: Autoridade",
      levelId: 4,
      phase: "simulation",
      success: false,
      score: 0,
      extensions: {
        field: "authority",
        required: true,
        completed: false,
        valueLength: 0,
        rawValueStoredInTelemetry: false,
      },
    });
    const snapshot = buildLiveAnalyticsSnapshot(
      {
        telemetry: [
          createTelemetryRecord({
            tenantId: "tenant-demo",
            userId: "user-demo",
            sessionId: "550e8400-e29b-41d4-a716-446655440000",
            statement,
          }),
        ],
        aiUsage: [],
        journeys: [],
        sessions: [],
      } satisfies AnalyticsSources,
      emptyAnalytics
    );

    expect(
      snapshot.gaps.find((gap) => gap.label === "Autoridade não validada")?.value
    ).toBeUndefined();
  });

  it("keeps unknown costs and absent patience samples distinct from zero", () => {
    const snapshot = buildLiveAnalyticsSnapshot({
      telemetry: [], journeys: [{ userId: "idle", currentLevel: 0, completedLevels: [] }], sessions: [],
      aiUsage: [{ sessionId: "session", provider: "synthetic", model: "unknown", promptTokens: 10, completionTokens: 0, estimatedCostUsd: null, ttfbMs: null }],
    });
    expect(snapshot.averageCostPerSession).toBeNull();
    expect(snapshot.averagePatienceRetention).toBeNull();
    expect(snapshot.bossWinRate).toBeNull();
    expect(snapshot.activeSdrs).toBe(0);
  });

  it("keeps small AI cost averages visible for managerial analytics", () => {
    const snapshot = buildLiveAnalyticsSnapshot(
      {
        telemetry: [],
        aiUsage: [
          {
            sessionId: "session-1",
            provider: "groq",
            model: "openai/gpt-oss-20b",
            promptTokens: 1349,
            completionTokens: 662,
            estimatedCostUsd: 0.018,
            ttfbMs: 646,
          },
          {
            sessionId: "session-2",
            provider: "unknown",
            model: "deterministic-fallback",
            promptTokens: 0,
            completionTokens: 0,
            estimatedCostUsd: 0,
            ttfbMs: 1200,
          },
          {
            sessionId: "session-3",
            provider: "unknown",
            model: "deterministic-fallback",
            promptTokens: 0,
            completionTokens: 0,
            estimatedCostUsd: 0,
            ttfbMs: 900,
          },
          {
            sessionId: "session-4",
            provider: "unknown",
            model: "deterministic-fallback",
            promptTokens: 0,
            completionTokens: 0,
            estimatedCostUsd: 0,
            ttfbMs: 800,
          },
          {
            sessionId: "session-5",
            provider: "unknown",
            model: "deterministic-fallback",
            promptTokens: 0,
            completionTokens: 0,
            estimatedCostUsd: 0,
            ttfbMs: 700,
          },
        ],
        journeys: [],
        sessions: [],
      } satisfies AnalyticsSources,
      emptyAnalytics
    );

    expect(snapshot.averageCostPerSession).toBe(0.0036);
  });

  it("counts learning tokens without attributing standalone learning costs to arena sessions", () => {
    const usage = { provider: "groq", model: "test", promptTokens: 120, completionTokens: 80, ttfbMs: null };
    const snapshot = buildLiveAnalyticsSnapshot({
      telemetry: [], journeys: [], sessions: [],
      aiUsage: [
        { ...usage, sessionId: "session-1", estimatedCostUsd: 0.1 },
        { ...usage, sessionId: null, estimatedCostUsd: 0.02 },
      ],
    });
    expect(snapshot.averageCostPerSession).toBe(0.1);
    expect(snapshot.aiTokensUsed).toBe(400);
  });

  it("keeps completed and in-progress levels separate for each journey", () => {
    const snapshot = buildLiveAnalyticsSnapshot(
      {
        telemetry: [],
        aiUsage: [],
        journeys: [
          { userId: "user-1", currentLevel: 2, completedLevels: [0, 1] },
          { userId: "user-2", currentLevel: 2, completedLevels: [0, 1, 2] },
        ],
        sessions: [],
      },
      emptyAnalytics
    );

    expect(snapshot.progressByLevel).toEqual([
      { level: "N0", completed: 2, inProgress: 0 },
      { level: "N1", completed: 2, inProgress: 0 },
      { level: "N2", completed: 1, inProgress: 1 },
      { level: "N3", completed: 0, inProgress: 0 },
      { level: "N4", completed: 0, inProgress: 0 },
      { level: "N5", completed: 0, inProgress: 0 },
    ]);
  });

  it("exports telemetry, AI usage and TAM rows as normalized CSV", () => {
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
      tamResponses: [
        {
          id: "tam-1",
          tenantId: "tenant-demo",
          userId: "user-demo",
          perceivedUsefulness: 5,
          perceivedEaseOfUse: 4,
          behavioralIntention: 5,
          comments: null,
          createdAt: "2026-06-27T00:00:00.000Z",
        },
      ],
    });

    expect(csv).toContain("source_type,tenant_id,user_id");
    expect(csv).toContain("telemetry_xapi");
    expect(csv).toContain("ai_usage");
    expect(csv).toContain("ai_provider,ai_model,prompt_tokens,completion_tokens,total_tokens");
    expect(csv).toContain("groq,llama-3.3-70b-versatile,120,48,168");
    expect(csv).toContain("tam_response");
    expect(csv).toContain("filled-crm-field");
    expect(csv).not.toContain("rawValue");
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
          patienceCurrent: 55,
          attemptSeed: "session-seed",
          personaContext: {
            attemptSeed: "context-seed",
            persona: { name: "Maria", mood: "cética" },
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
          patienceCurrent: 70,
          attemptSeed: null,
          personaContext: null,
          completedAt: null,
          startedAt: "2026-06-26T00:00:00.000Z",
        },
      ],
      tamResponses: [],
    });

    expect(csv).toContain("simulation_session,tenant-demo,user-demo,,2,boss");
    expect(csv).toContain("context-seed,Maria,cética,Diretora Comercial");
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
      tamResponses: [],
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
                patience: 0,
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
          patienceCurrent: 100,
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
      tamResponses: [
        {
          id: "tam-optional",
          tenantId: "tenant-demo",
          userId: null,
          perceivedUsefulness: 0,
          perceivedEaseOfUse: 0,
          behavioralIntention: 0,
          comments: null,
          createdAt: "2026-06-27T00:00:00.000Z",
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
    expect(csv).toContain("tam_response,tenant-demo,,,,,tam-optional");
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
    tamResponses: [],
  };
  const getAcademicEvidenceForActor = vi.fn().mockResolvedValue(evidence);

  vi.doMock("@/lib/auth/route-guard", () => ({
    requireRouteActor: vi.fn().mockResolvedValue(actor),
    authRouteErrorResponse: vi.fn(() => null),
  }));
  vi.doMock("@/lib/supabase/store", () => ({ getAcademicEvidenceForActor }));

  return { actor, evidence, getAcademicEvidenceForActor };
}
