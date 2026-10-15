import { z } from "zod";
import {
  MAX_CRM_FIELD_LENGTH,
  MAX_SIMULATION_MESSAGE_LENGTH,
  MAX_SIMULATION_HISTORY_MESSAGES,
} from "@/constants/game";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES } from "@/helpers/game/level-zero";

export const gameLevelIdSchema = z.coerce.number().int().min(0).max(5);

const gamePhaseSchema = z.enum(["briefing", "warmup", "simulation", "boss"]);

const crmFieldSchema = z.enum([
  "company",
  "contactName",
  "authority",
  "pain",
  "budget",
  "timing",
  "nextStep",
  "scheduledAt",
  "notes",
]);

const crmValueSchema = z.string().trim().max(MAX_CRM_FIELD_LENGTH).optional();

export const crmStateSchema = z.object({
  company: crmValueSchema,
  contactName: crmValueSchema,
  authority: crmValueSchema,
  pain: crmValueSchema,
  budget: crmValueSchema,
  timing: crmValueSchema,
  nextStep: crmValueSchema,
  scheduledAt: crmValueSchema,
  notes: crmValueSchema,
});

export const simulationMessagePayloadSchema = z.object({
  message: z.string().trim().min(1).max(MAX_SIMULATION_MESSAGE_LENGTH),
  levelId: gameLevelIdSchema.optional(),
  phase: gamePhaseSchema.default("simulation"),
  sessionId: z.string().uuid(),
  turnId: z.string().uuid(),
  currentPatience: z.number().finite().min(0).max(100).optional(),
  crmState: crmStateSchema.optional(),
  journey: z.unknown().optional(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(MAX_SIMULATION_MESSAGE_LENGTH) })).max(MAX_SIMULATION_HISTORY_MESSAGES).optional(),
});

export const completeLevelZeroPayloadSchema = z.object({
  action: z.literal("complete-level-zero"),
  sessionId: z.string().uuid(),
  flashcardsReviewed: z.number().int().min(0).max(LEVEL_ZERO_FLASHCARDS.length),
  matchScore: z.number().int().min(0).max(LEVEL_ZERO_MATCHES.length),
});

export const setPhasePayloadSchema = z.object({
  action: z.literal("set-phase"),
  levelId: gameLevelIdSchema,
  phase: gamePhaseSchema,
});

export const crmFieldPayloadSchema = z.object({
  sessionId: z.string().uuid(),
  levelId: gameLevelIdSchema.min(4),
  phase: z.enum(["simulation", "boss"]),
  currentPatience: z.number().finite().min(0).max(100).optional(),
  field: crmFieldSchema,
  valueLength: z.number().int().min(0).max(MAX_CRM_FIELD_LENGTH),
  crmState: crmStateSchema,
});
