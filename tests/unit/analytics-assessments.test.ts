import { describe, expect, it } from "vitest";
import {
  gapLabel,
  readAssessmentEvents,
} from "@/helpers/analytics/assessments";
import type { TelemetryRecord } from "@/types/domain";

function assessmentRecord({
  id,
  sessionId,
  createdAt,
  overrides = {},
}: {
  id: string;
  sessionId: string;
  createdAt: string;
  overrides?: Record<string, unknown>;
}): TelemetryRecord {
  return {
    id,
    tenantId: "tenant-1",
    userId: "user-1",
    sessionId,
    createdAt,
    xapiStatement: {
      verb: { id: "evaluated-turn" },
      result: {
        success: false,
        extensions: {
          sessionId: "spoofed-session",
          turnId: `turn-${id}`,
          levelId: 3,
          ruleVersion: "pedagogy-v2",
          applicableCriteria: ["n3.acknowledged"],
          failureCodes: ["missing:n3.acknowledged"],
          technique: "acolhimento_de_objecao",
          terminalOutcome: "active",
          ...overrides,
        },
      },
    },
  };
}

describe("analytics assessment events", () => {
  it("keeps only complete evaluated turns in deterministic order and trusts the record session", () => {
    const later = assessmentRecord({
      id: "b",
      sessionId: "session-b",
      createdAt: "2026-01-02T00:00:00.000Z",
    });
    const sameTimeFirst = assessmentRecord({
      id: "a",
      sessionId: "session-a",
      createdAt: "2026-01-02T00:00:00.000Z",
    });
    const invalidRule = assessmentRecord({
      id: "invalid-rule",
      sessionId: "session-invalid",
      createdAt: "2026-01-01T00:00:00.000Z",
      overrides: { ruleVersion: "legacy" },
    });
    const wrongVerb = {
      ...assessmentRecord({
        id: "wrong-verb",
        sessionId: "session-wrong",
        createdAt: "2025-12-31T00:00:00.000Z",
      }),
      xapiStatement: {
        verb: { id: "answered" },
        result: { success: true, extensions: {} },
      },
    };

    const events = readAssessmentEvents([
      later,
      wrongVerb,
      invalidRule,
      sameTimeFirst,
    ]);

    expect(events.map(({ sessionId, turnId }) => ({ sessionId, turnId }))).toEqual([
      { sessionId: "session-a", turnId: "turn-a" },
      { sessionId: "session-b", turnId: "turn-b" },
    ]);
    expect(events.every((event) => event.success === false)).toBe(true);
  });

  it("labels known criteria while preserving unknown criteria and standalone violations", () => {
    expect(gapLabel("n3.acknowledged")).toBe("N3: Acolhimento");
    expect(gapLabel("n4.custom-criterion")).toBe("N4: custom-criterion");
    expect(gapLabel("automatic-discount")).toBe("Desconto automático");
    expect(gapLabel("custom-violation")).toBe("custom-violation");
  });
});
