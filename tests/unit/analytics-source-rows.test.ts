import { describe, expect, it } from "vitest";
import {
  mapAnalyticsSourceRows,
  mapTamSourceRows,
} from "@/helpers/analytics/source-rows";

describe("analytics source rows", () => {
  it("maps database-shaped rows to the domain analytics sources", () => {
    const result = mapAnalyticsSourceRows({
      telemetry: [
        {
          id: "telemetry-1",
          tenant_id: "tenant-1",
          user_id: null,
          session_id: null,
          xapi_statement: { verb: { id: "answered" } },
          created_at: "2026-08-10T12:00:00.000Z",
        },
      ],
      aiUsage: [
        {
          session_id: "marker-row",
          related_session_id: "session-1",
          provider: "accounting-marker",
          model: "simulation-commit",
          prompt_tokens: 0,
          completion_tokens: 0,
          estimated_cost_usd: "0",
          ttfb_ms: null,
        },
        {
          session_id: "session-1",
          provider: "groq",
          model: "model-1",
          prompt_tokens: 12,
          completion_tokens: 4,
          estimated_cost_usd: "0.003",
          ttfb_ms: 124,
        },
      ],
      journeys: [{ user_id: "user-1", current_level: 2, completed_levels: [0, 1] }],
      sessions: [
        {
          user_id: "user-1",
          level_id: 2,
          phase: "simulation",
          status: "active",
          patience_current: 63,
          attempt_seed: null,
          persona_context: { persona: "Ana" },
          completed_at: null,
          started_at: "2026-08-10T12:00:00.000Z",
        },
      ],
    });

    expect(result).toEqual({
      telemetry: [
        {
          id: "telemetry-1",
          tenantId: "tenant-1",
          userId: "",
          sessionId: "",
          xapiStatement: {
            actor: { id: null }, verb: { id: "answered" }, object: {},
            result: { score: {}, extensions: { sessionId: null } },
            context: { extensions: { tenantId: "tenant-1", userId: null, sessionId: null } },
          },
          createdAt: "2026-08-10T12:00:00.000Z",
        },
      ],
      aiUsage: [
        {
          sessionId: "session-1",
          provider: "groq",
          model: "model-1",
          promptTokens: 12,
          completionTokens: 4,
          estimatedCostUsd: 0.003,
          ttfbMs: 124,
        },
      ],
      journeys: [{ userId: "user-1", currentLevel: 2, completedLevels: [0, 1] }],
      sessions: [
        {
          userId: "user-1",
          levelId: 2,
          phase: "simulation",
          status: "active",
          patienceCurrent: 63,
          attemptSeed: null,
          personaContext: { persona: "Ana" },
          completedAt: null,
          startedAt: "2026-08-10T12:00:00.000Z",
        },
      ],
    });
  });

  it("preserves present optional identifiers and accepts empty source collections", () => {
    expect(
      mapAnalyticsSourceRows({
        telemetry: [
          {
            id: "telemetry-2",
            tenant_id: "tenant-1",
            user_id: "user-2",
            session_id: "session-2",
            xapi_statement: {},
            created_at: "2026-08-11T12:00:00.000Z",
          },
        ],
        aiUsage: [],
        journeys: [],
        sessions: [],
      })
    ).toEqual({
      telemetry: [
        {
          id: "telemetry-2",
          tenantId: "tenant-1",
          userId: "user-2",
          sessionId: "session-2",
          xapiStatement: {
            actor: { id: "user-2" }, verb: {}, object: {},
            result: { score: {}, extensions: { sessionId: "session-2" } },
            context: { extensions: { tenantId: "tenant-1", userId: "user-2", sessionId: "session-2" } },
          },
          createdAt: "2026-08-11T12:00:00.000Z",
        },
      ],
      aiUsage: [],
      journeys: [],
      sessions: [],
    });
  });

  it("maps TAM rows without inventing absent optional identity or comments", () => {
    expect(
      mapTamSourceRows([
        {
          id: "tam-1",
          tenant_id: "tenant-1",
          user_id: null,
          perceived_usefulness: 5,
          perceived_ease_of_use: 4,
          behavioral_intention: 3,
          comments: null,
          created_at: "2026-08-12T12:00:00.000Z",
        },
      ])
    ).toEqual([
      {
        id: "tam-1",
        tenantId: "tenant-1",
        userId: null,
        perceivedUsefulness: 5,
        perceivedEaseOfUse: 4,
        behavioralIntention: 3,
        comments: null,
        createdAt: "2026-08-12T12:00:00.000Z",
      },
    ]);
  });
});
