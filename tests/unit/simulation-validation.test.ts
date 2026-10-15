import { describe, expect, it } from "vitest";
import {
  INITIAL_LEAD_PATIENCE,
  MAX_CRM_FIELD_LENGTH,
  MAX_SIMULATION_MESSAGE_LENGTH,
} from "@/constants/game";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES } from "@/helpers/game/level-zero";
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
      sessionId,
      turnId: "22222222-2222-4222-8222-222222222222",
      message: "  Qual impacto isso gera hoje?  ",
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.message).toBe("Qual impacto isso gera hoje?");
    }
    expect(
      simulationMessagePayloadSchema.safeParse({ sessionId, turnId: "22222222-2222-4222-8222-222222222222", message: "   " }).success
    ).toBe(false);
    expect(
      simulationMessagePayloadSchema.safeParse({
        sessionId,
      turnId: "22222222-2222-4222-8222-222222222222",
        message: "a".repeat(MAX_SIMULATION_MESSAGE_LENGTH + 1),
      }).success
    ).toBe(false);
  });

  it("rejects non-finite patience outside the playable range", () => {
    expect(
      simulationMessagePayloadSchema.safeParse({
        sessionId,
      turnId: "22222222-2222-4222-8222-222222222222",
        message: "Qual impacto isso gera hoje?",
        currentPatience: Number.POSITIVE_INFINITY,
      }).success
    ).toBe(false);
    expect(
      simulationMessagePayloadSchema.safeParse({
        sessionId,
      turnId: "22222222-2222-4222-8222-222222222222",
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
      sessionId,
      turnId: "22222222-2222-4222-8222-222222222222",
      flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
      matchScore: LEVEL_ZERO_MATCHES.length,
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.action).toBe("complete-level-zero");
    }
    expect(
      completeLevelZeroPayloadSchema.safeParse({
        action: "complete-level-zero",
        sessionId,
      turnId: "22222222-2222-4222-8222-222222222222",
        flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length + 1,
        matchScore: LEVEL_ZERO_MATCHES.length,
      }).success
    ).toBe(false);
  });

  it("keeps the phase-change action with an integer level identifier", () => {
    const valid = setPhasePayloadSchema.safeParse({
      action: "set-phase",
      levelId: 3,
      phase: "boss",
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.action).toBe("set-phase");
    }
  });

  it("uses the shared initial patience in a valid message payload", () => {
    const result = simulationMessagePayloadSchema.safeParse({
      sessionId,
      turnId: "22222222-2222-4222-8222-222222222222",
      message: "Qual impacto isso gera hoje?",
      currentPatience: INITIAL_LEAD_PATIENCE,
    });

    expect(result.success).toBe(true);
  });
});
