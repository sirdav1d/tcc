import { describe, expect, it } from "vitest";
import {
  MAX_CRM_FIELD_LENGTH,
  MAX_SIMULATION_MESSAGE_LENGTH,
} from "@/constants/game";
import { buildAttempt } from "./support/attempt";
import { levelZeroEvidence } from "./support/level-zero";
import { buildSimulationEvaluation } from "./support/simulation";
import {
  attemptViewSchema,
  completeLevelZeroPayloadSchema,
  crmStateSchema,
  gameLevelIdSchema,
  setPhasePayloadSchema,
  simulationEvaluationSchema,
  simulationMessagePayloadSchema,
} from "@/lib/validation/simulation";

const sessionId = "11111111-1111-4111-8111-111111111111";

describe("simulation validation", () => {
  it("accepts only whole game level identifiers from zero through five", () => {
    expect(gameLevelIdSchema.safeParse(0).success).toBe(true);
    expect(gameLevelIdSchema.safeParse(5).success).toBe(true);
    expect(gameLevelIdSchema.safeParse(1.5).success).toBe(false);
    expect(gameLevelIdSchema.safeParse(6).success).toBe(false);
  });

  it("trims a valid simulation message and rejects empty or oversized content", () => {
    const valid = simulationMessagePayloadSchema.safeParse({
      sessionId, requestId: sessionId, expectedStateVersion: 0,
      message: "  Qual impacto isso gera hoje?  ",
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.message).toBe("Qual impacto isso gera hoje?");
    }
    expect(
      simulationMessagePayloadSchema.safeParse({ sessionId, message: "   " }).success
    ).toBe(false);
    expect(
      simulationMessagePayloadSchema.safeParse({
        sessionId, requestId: sessionId, expectedStateVersion: 0,
        message: "a".repeat(MAX_SIMULATION_MESSAGE_LENGTH + 1),
      }).success
    ).toBe(false);
  });

  it("rejects CRM fields longer than the shared safety limit", () => {
    expect(
      crmStateSchema.safeParse({ authority: "a".repeat(MAX_CRM_FIELD_LENGTH + 1) })
        .success
    ).toBe(false);
  });

  it("keeps the level zero action and rejects impossible completion counts", () => {
    const valid = completeLevelZeroPayloadSchema.safeParse({
      action: "complete-level-zero",
      sessionId, requestId: sessionId, expectedStateVersion: 0,
      ...levelZeroEvidence,
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.action).toBe("complete-level-zero");
    }
    expect(
      completeLevelZeroPayloadSchema.safeParse({
        action: "complete-level-zero",
        sessionId, requestId: sessionId, expectedStateVersion: 0,
        ...levelZeroEvidence,
        reviewedDiscCards: [...levelZeroEvidence.reviewedDiscCards, "extra"],
      }).success
    ).toBe(false);
  });

  it("keeps the phase-change action with an integer level identifier", () => {
    const valid = setPhasePayloadSchema.safeParse({
      action: "set-phase", expectedJourneyVersion: 0,
      levelId: 3,
      phase: "boss",
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.action).toBe("set-phase");
    }
  });

  it("accepts an evaluation that carries no patience state", () => {
    expect(simulationEvaluationSchema.safeParse(buildSimulationEvaluation()).success).toBe(true);
  });

  it.each([{ patienceDelta: -12 }, { currentPatience: 70 }])(
    "rejects evaluations that still carry patience state %j",
    (patience) => {
      const result = simulationEvaluationSchema.safeParse({ ...buildSimulationEvaluation(), ...patience });

      expect(result.success).toBe(false);
    }
  );

  it("accepts the prompt-injection termination reason and rejects any other", () => {
    const evaluation = buildSimulationEvaluation({ gameOver: true });

    expect(
      simulationEvaluationSchema.safeParse({ ...evaluation, terminationReason: "prompt_injection" }).success
    ).toBe(true);
    expect(
      simulationEvaluationSchema.safeParse({ ...evaluation, terminationReason: "time_expired" }).success
    ).toBe(false);
  });

  describe("attempt view", () => {
    it("accepts an active attempt whose lead hides the DiSC profile", () => {
      const view = buildAttempt({ lead: { name: "Aline Barbosa", role: "Diretora Comercial", disc: null } });

      expect(attemptViewSchema.safeParse(view).success).toBe(true);
    });

    it("accepts a finished attempt with the revealed DiSC profile, reason and criteria", () => {
      const view = buildAttempt({
        status: "game_over",
        terminationReason: "time_expired",
        lead: { name: "Aline Barbosa", role: "Diretora Comercial", disc: "C" },
        observedCriteria: ["n1.identify-need"],
      });

      expect(attemptViewSchema.safeParse(view).success).toBe(true);
    });

    it("accepts checklist items without answers and an attempt without decision notices", () => {
      const view = buildAttempt({ levelId: 1, checklist: [{ id: "segment", label: "Segmento", state: "verified-ok" }] });

      expect(attemptViewSchema.safeParse(view).success).toBe(true);
    });

    it("accepts an answered checklist item with the lead's quote and the decision notices", () => {
      const view = buildAttempt({
        levelId: 1,
        status: "completed",
        checklist: [{ id: "segment", label: "Segmento", state: "answered", answer: "É para a empresa." }],
        decisionNotices: { incomplete: 1, mismatch: 0 },
      });

      expect(attemptViewSchema.safeParse(view).success).toBe(true);
    });

    it("rejects a termination reason outside the known reasons", () => {
      const view = { ...buildAttempt(), terminationReason: "abandoned" };

      expect(attemptViewSchema.safeParse(view).success).toBe(false);
    });

    it("rejects a lead DiSC profile outside D, I, S and C", () => {
      const view = buildAttempt({ lead: { name: "Aline Barbosa", role: "Diretora Comercial", disc: "X" as "D" } });

      expect(attemptViewSchema.safeParse(view).success).toBe(false);
    });

    it("rejects the retired patience field", () => {
      expect(attemptViewSchema.safeParse({ ...buildAttempt(), patience: 70 }).success).toBe(false);
    });

    it.each(["bossTimeLimitMs", "terminationReason", "lead", "observedCriteria"])(
      "requires %s in the attempt view",
      (field) => {
        const view: Record<string, unknown> = { ...buildAttempt() };
        delete view[field];

        expect(attemptViewSchema.safeParse(view).success).toBe(false);
      }
    );
  });
});
