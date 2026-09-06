import { z } from "zod";
import {
  MAX_CRM_FIELD_LENGTH,
  MIN_LEARNING_CRM_FIELD_LENGTH,
  MAX_SIMULATION_MESSAGE_LENGTH,
} from "@/constants/game";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_METHODOLOGY_CARDS } from "@/constants/level-zero";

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
  currentPatience: z.number().finite().min(0).max(100).optional(),
  crmState: crmStateSchema.optional(),
  journey: z.unknown().optional(),
});

const learningCrmValue = z.string().trim().min(MIN_LEARNING_CRM_FIELD_LENGTH).max(MAX_CRM_FIELD_LENGTH);

export const completeLevelZeroPayloadSchema = z.object({
  action: z.literal("complete-level-zero"),
  sessionId: z.string().uuid(),
  reviewedDiscCards: z.array(z.string().max(30)).max(LEVEL_ZERO_FLASHCARDS.length),
  reviewedMethodologyCards: z.array(z.string().max(30)).max(LEVEL_ZERO_METHODOLOGY_CARDS.length),
  answers: z.object({
    budget: z.string().max(30),
    authority: z.string().max(30),
    need: z.string().max(30),
    timing: z.string().max(30),
    disc: z.string().max(30),
    handoff: z.string().max(30),
  }),
  leadDraft: z.object({
    company: learningCrmValue,
    contactName: learningCrmValue,
    authority: learningCrmValue,
    pain: learningCrmValue,
    budget: learningCrmValue,
    timing: learningCrmValue,
    nextStep: learningCrmValue,
  }),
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
  currentPatience: z.number().finite().min(0).max(100),
  field: crmFieldSchema,
  valueLength: z.number().int().min(0).max(MAX_CRM_FIELD_LENGTH),
  crmState: crmStateSchema,
});
