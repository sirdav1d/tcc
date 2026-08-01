import { describe, expect, it } from "vitest";
import { academicEvidenceToCsv } from "@/helpers/academic/export";
import {
  buildLiveAnalyticsSnapshot,
  emptyAnalytics,
  type AnalyticsSources,
} from "@/helpers/analytics/snapshot";
import { createTelemetryRecord, createXapiStatement } from "@/lib/telemetry/xapi";

describe("academic analytics exports", () => {
  it("counts cleared required CRM fields as competence gaps", () => {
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
    ).toBe(100);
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
});
