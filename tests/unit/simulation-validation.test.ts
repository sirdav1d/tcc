import { describe, expect, it } from "vitest";
import {
  MAX_CRM_FIELD_LENGTH,
  MAX_SIMULATION_MESSAGE_LENGTH,
} from "@/constants/game";
import { levelZeroEvidence } from "./support/level-zero";
import {
  completeLevelZeroPayloadSchema,
  crmStateSchema,
  gameLevelIdSchema,
  setPhasePayloadSchema,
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

  it("rejects non-finite patience outside the playable range", () => {
    expect(
      simulationMessagePayloadSchema.safeParse({
        sessionId, requestId: sessionId, expectedStateVersion: 0,
        message: "Qual impacto isso gera hoje?",
        currentPatience: Number.POSITIVE_INFINITY,
      }).success
    ).toBe(false);
    expect(
      simulationMessagePayloadSchema.safeParse({
        sessionId, requestId: sessionId, expectedStateVersion: 0,
        message: "Qual impacto isso gera hoje?",
        currentPatience: 101,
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

  it("rejects even valid patience supplied by the browser", () => {
    const result = simulationMessagePayloadSchema.safeParse({
      sessionId, requestId: sessionId, expectedStateVersion: 0,
      message: "Qual impacto isso gera hoje?",
      currentPatience: 70,
    });

    expect(result.success).toBe(false);
  });
});
