import { z } from "zod";
import {
  MAX_CRM_FIELD_LENGTH,
  MIN_LEARNING_CRM_FIELD_LENGTH,
  MAX_SIMULATION_MESSAGE_LENGTH,
} from "@/constants/game";
import {
  LEVEL_ZERO_FLASHCARDS,
  LEVEL_ZERO_METHODOLOGY_CARDS,
} from "@/constants/level-zero";
import { WARMUPS, WARMUP_VERSION } from "@/constants/warmups";
import {
  CONDITION_MAX_CHARACTERS,
  IDEAS_PER_REPLY,
  NEGOTIATION_CONDITIONS,
  WRITTEN_DIAGNOSIS_MAX_CHARACTERS,
} from "@/constants/pedagogy";
import type { WarmupLevel } from "@/types/warmup";

export const submitWarmupSchema = z
  .object({
    levelId: z.number().int().min(1).max(5),
    expectedJourneyVersion: z.number().int().nonnegative(),
    version: z.literal(WARMUP_VERSION),
    answers: z.record(z.string().max(30), z.string().max(30)),
  })
  .strict()
  .refine(
    (input) =>
      Object.entries(input.answers).every(([id, answer]) =>
        WARMUPS[input.levelId as WarmupLevel]?.some(
          (q) =>
            q.id === id && q.options.some((option) => option.id === answer),
        ),
      ),
    { message: "Questão ou alternativa inválida." },
  );

export const gameLevelIdSchema = z.coerce.number().int().min(0).max(5);

const gamePhaseSchema = z.enum(["briefing", "warmup", "simulation", "boss"]);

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

const learningCrmValue = z
  .string()
  .trim()
  .min(MIN_LEARNING_CRM_FIELD_LENGTH)
  .max(MAX_CRM_FIELD_LENGTH);

export const completeLevelZeroPayloadSchema = z.object({
  action: z.literal("complete-level-zero"),
  sessionId: z.string().uuid(),
  reviewedDiscCards: z
    .array(z.string().max(30))
    .max(LEVEL_ZERO_FLASHCARDS.length),
  reviewedMethodologyCards: z
    .array(z.string().max(30))
    .max(LEVEL_ZERO_METHODOLOGY_CARDS.length),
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

export const setPhasePayloadSchema = z
  .object({
    action: z.literal("set-phase"),
    levelId: gameLevelIdSchema,
    phase: gamePhaseSchema,
    expectedJourneyVersion: z.number().int().nonnegative(),
    adminOverride: z.boolean().default(false),
  })
  .strict();

export const simulationMessagePayloadSchema = z
  .object({
    sessionId: z.string().uuid(),
    requestId: z.string().uuid(),
    expectedStateVersion: z.number().int().nonnegative(),
    message: z.string().trim().min(1).max(MAX_SIMULATION_MESSAGE_LENGTH),
    kind: z.enum(["message", "diagnosis", "qualify", "disqualify", "offer", "schedule"]).optional(),
  })
  .strict()
  .refine((value) => value.kind !== "diagnosis" || value.message.length <= WRITTEN_DIAGNOSIS_MAX_CHARACTERS, { path: ["message"] });
export const startSimulationAttemptSchema = z
  .object({
    requestId: z.string().uuid(),
    expectedJourneyVersion: z.number().int().nonnegative(),
    phase: z.enum(["simulation", "boss"]),
  })
  .strict();
export const restartSimulationAttemptSchema =
  startSimulationAttemptSchema.extend({
    sessionId: z.string().uuid(),
    expectedStateVersion: z.number().int().nonnegative(),
  });
export const syncSimulationClockSchema = z
  .object({ sessionId: z.string().uuid() })
  .strict();
export const simulationOpeningPayloadSchema = syncSimulationClockSchema;
export const crmPatchSchema = z
  .object({
    sessionId: z.string().uuid(),
    requestId: z.string().uuid(),
    expectedCrmVersion: z.number().int().nonnegative(),
    patch: crmStateSchema.strict(),
  })
  .strict();

const attemptChecklistItemSchema = z
  .object({
    id: z.string().regex(/^(?:segment|size|red-flag:[0-2]|cause|consequence|impact|summary)$/),
    label: z.string(),
    state: z.enum(["pending", "answered", "verified-ok", "verified-blocking"]),
    answer: z.string().nullable().optional(),
  })
  .strict();

// Without a consequence in the case, the database still lists the old third stage, which the matches no longer have. The browser parses again
// what the server has already parsed.
const diagnosisStages = z.array(z.object({ id: z.enum(["today", "obstacle", "impact", "goal"]), done: z.boolean() }).strict()).min(2).max(3)
  .transform((stages) => stages.flatMap(({ id, done }) => (id === "goal" ? [] : [{ id, done }])));
const attemptDiagnosisSchema = z
  .object({
    moment: z.enum(["conversation", "ready", "closed"]),
    questions: z.number().int().nonnegative(),
    stages: diagnosisStages,
    hints: z.array(z.object({ topic: z.string(), question: z.string() }).strict()),
    submissionsLeft: z.number().int().nonnegative(),
    notice: z.string().nullable(),
    draft: z.string().nullable(),
    result: z
      .object({
        need: z.string(), reason: z.string(), diagnosis: z.string(),
        supports: z.array(z.object({ diagnosisQuote: z.string(), leadQuote: z.string() }).strict()),
        missed: z.array(z.string()), comment: z.string(),
      })
      .strict()
      .nullable(),
  })
  .strict();
const negotiationStage = z.enum(["acknowledge", "reason", "answer"]);
// An attempt opened before the terms existed has none.
const negotiationOfferSchema = z.object({ product: z.string(), price: z.number().int().nonnegative(), payment: z.string().optional(), delivery: z.string().optional() }).strict();
const attemptHandoffSchema = z
  .object({
    reportsLeft: z.number().int().nonnegative(),
    notice: z.string().nullable(),
    result: z
      .object({
        crm: z.array(z.object({ field: z.enum(["contactName", "budget", "authority", "pain", "timing", "notes"]), verdict: z.enum(["right", "wrong", "not-said"]) }).strict()),
        report: z.string().nullable(), wrongTimes: z.number().int().nonnegative(), meeting: z.string().nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();
const attemptSaleSchema = z
  .object({
    moment: z.enum(["profile", "problem", "offer", "handoff"]),
    gate: z.enum(["decide", "send-offer", "report", "schedule"]).nullable(),
    offer: negotiationOfferSchema.nullable(),
    slots: z.array(z.object({ id: z.string(), label: z.string() }).strict()).nullable().optional(),
    handoff: attemptHandoffSchema.nullable().optional(),
  })
  .strict();
export const attemptNegotiationSchema = z
  .object({
    offer: negotiationOfferSchema,
    conditions: z.array(z.object({ id: z.string(), text: z.string() }).strict()),
    fictional: z.boolean(),
    // Level 5 gives no help while it runs, so the view brings no stage.
    stages: z.array(z.object({ id: negotiationStage, done: z.boolean() }).strict()).refine(({ length }) => length === 0 || length === 3),
    hint: z.string().nullable(),
    notice: z.string().nullable(),
    result: z
      .object({
        objection: z.string(),
        literal: z.boolean(),
        reason: z.string(),
        answer: z.string(),
        quotes: z
          .object({ acknowledge: z.string().nullable(), reason: z.string().nullable(), answer: z.string().nullable() })
          .strict(),
        mistakes: z.array(
          z.object({ kind: z.enum(["early-discount", "confrontation", "promise"]), quote: z.string() }).strict(),
        ),
      })
      .strict()
      .nullable(),
  })
  .strict();
export const attemptViewSchema = z
  .object({
    id: z.string().uuid(),
    levelId: z.number().int().min(1).max(5),
    phase: z.enum(["simulation", "boss"]),
    status: z.enum(["active", "completed", "game_over", "abandoned"]),
    stateVersion: z.number().int().nonnegative(),
    crmVersion: z.number().int().nonnegative(),
    crm: crmStateSchema.required().strict(),
    messages: z.array(
      z
        .object({
          id: z.string(),
          role: z.enum(["user", "assistant"]),
          content: z.string(),
        })
        .strict(),
    ),
    serverNow: z.string().datetime({ offset: true }),
    activeElapsedMs: z
      .number()
      .int()
      .nonnegative()
      .max(Number.MAX_SAFE_INTEGER),
    clockPaused: z.boolean(),
    bossTimeLimitMs: z.number().int().positive(),
    terminationReason: z.enum(["time_expired", "prompt_injection"]).nullable(),
    lead: z
      .object({
        name: z.string(),
        role: z.string().nullable(),
        disc: z.enum(["D", "I", "S", "C"]).nullable(),
      })
      .strict()
      .nullable(),
    observedCriteria: z.array(z.string()),
    checklist: z.array(attemptChecklistItemSchema),
    decisionNotices: z
      .object({
        incomplete: z.number().int().nonnegative(),
        mismatch: z.number().int().nonnegative(),
      })
      .strict()
      .nullable()
      .optional(),
    diagnosis: attemptDiagnosisSchema.nullable().optional(),
    diagnosisNotices: z
      .object({
        earlyOffer: z.number().int().nonnegative(),
        earlySummary: z.number().int().nonnegative(),
        incompleteSummary: z.number().int().nonnegative(),
        wrongSummary: z.number().int().nonnegative(),
        // Absent until migration 20261223230000 runs.
        confrontation: z.number().int().nonnegative().optional(),
      })
      .strict()
      .nullable()
      .optional(),
    negotiation: attemptNegotiationSchema.nullable().optional(),
    sale: attemptSaleSchema.nullable().optional(),
  })
  .strict();

export const simulationTurnRejectionSchema = z.object({
  code: z.enum(["state-conflict", "turn-not-replayable"]),
  attempt: attemptViewSchema.nullable().catch(null),
});

// Plain enums: Groq rejects "none" when `reason` mixes a pattern with a literal.
const ICP_CRITERION_REFS = [
  "segment",
  "size",
  "redFlag:0",
  "redFlag:1",
  "redFlag:2",
] as const;
export const levelOneIntentsSchema = z
  .object({
    asked: z.array(z.enum(ICP_CRITERION_REFS)).max(5),
    decision: z.enum(["none", "advance", "disqualify"]),
    reason: z.enum([...ICP_CRITERION_REFS, "none"]),
    respectful: z.boolean(),
  })
  .strict();
const disclosedFactIdSchema = z
  .string()
  .regex(/^(?:customer-segment|sales-team-size|red-flag:[0-2]|pain-cause|pain-consequence|pain-impact)$/);
const caseText = z.string().trim().min(1).max(240);
const leadClueSchema = z.object({ fact: caseText, topic: caseText, question: caseText }).strict();
// Each stage has one decisive clue by construction: asking the model to mark it left stages without any.
const stageClues = z.object({ key: leadClueSchema, extra: leadClueSchema }).strict();
// What the provider writes for a case: the server assigns ids and stages, and decides whether the request fits.
export const leadCaseSchema = z
  .object({
    complaint: caseText,
    request: caseText,
    routine: z.string().trim().min(1).max(600),
    clues: z.object({ today: stageClues, obstacle: stageClues, impact: stageClues }).strict(),
    need: caseText,
    reason: caseText,
    closing: z.object({ ready: caseText, closed: caseText }).strict(),
    leadReplyText: z.string().trim().min(1).max(600),
    // Written last: the AI checks its own case, which no rule on words can do ("desktop" and "estação de trabalho").
    requestWouldHelp: z.boolean(),
  })
  .strict();
const offerTermText = z.string().trim().max(240);
// What the provider writes for a negotiation: another reading of the case says which condition answers it. `conditions` is empty when the company registered its own.
export const negotiationCaseSchema = z
  .object({
    product: caseText,
    price: z.number().int().nonnegative(),
    // Empty when the company registered its conditions: the offer then takes its terms from them.
    payment: offerTermText,
    delivery: offerTermText,
    routine: z.string().trim().min(1).max(600),
    reason: caseText,
    sign: caseText,
    // After the reason: the invented ones are written to answer it.
    conditions: z.array(z.object({ kind: caseText, text: z.string().trim().min(3).max(CONDITION_MAX_CHARACTERS) }).strict()).max(NEGOTIATION_CONDITIONS.max),
    closing: z.object({ won: caseText, lost: caseText }).strict(),
    leadReplyText: z.string().trim().min(1).max(600),
  })
  .strict();
// What the provider writes for a sale, in the order of the conversation: the server already has the facts, the numbers and the conditions.
export const saleVoiceSchema = z
  .object({
    leadReplyText: caseText,
    routine: caseText,
    problem: caseText,
    impact: caseText,
    product: caseText,
    objection: caseText,
    closing: z.object({ won: caseText, lost: caseText }).strict(),
  })
  .strict();
export const simulationEvaluationSchema = z
  .object({
    ruleVersion: z.enum(["pedagogy-v2", "attempt-v2-unconfigured"]).optional(),
    failureCodes: z.array(z.string()).optional(),
    evidenceIds: z.array(z.string()).optional(),
    leadReplyText: z.string(),
    closingText: z.string().optional(),
    techniqueIdentified: z.enum([
      "triagem",
      "investigacao_de_dor",
      "acolhimento_de_objecao",
      "qualificacao_avancada",
      "fechamento",
      "prompt_injection",
      "superficial",
      "produto_antes_da_dor",
    ]),
    feedback: z.string(),
    gameOver: z.boolean(),
    levelCompleted: z.boolean(),
    bossUnlocked: z.boolean(),
    recoveryWinsNeeded: z.number().int().nonnegative(),
    telemetryVerbs: z.array(z.string()),
    promptInjectionDetected: z.boolean(),
    terminationReason: z.literal("prompt_injection").optional(),
    ttfbMs: z.number().nonnegative().nullable().optional(),
    modelLatencyMs: z.number().nonnegative().optional(),
    modelUsed: z.string().optional(),
    usageAccounted: z.boolean().optional(),
    promptTokens: z.number().int().nonnegative().optional(),
    completionTokens: z.number().int().nonnegative().optional(),
    totalTokens: z.number().int().nonnegative().optional(),
    estimatedCostUsd: z.number().nonnegative().optional(),
    aiFallbackReason: z.literal("live-ai-provider-or-schema-error").optional(),
    // Only in evaluations stored before levels 4 and 5 became a conversation.
    aiFailureModels: z.array(z.string()).optional(),
    intents: levelOneIntentsSchema.optional(),
    disclosedFactIds: z.array(disclosedFactIdSchema).max(5).optional(),
    disclosures: z
      .array(
        z
          .object({
            factId: disclosedFactIdSchema,
            quote: z.string().min(1).max(240),
          })
          .strict(),
      )
      .max(5)
      .optional(),
    levelOne: z
      .object({
        vagueFactId: z.string().min(1).nullable(),
        decisionNotice: z
          .enum(["incomplete", "mismatch"])
          .nullable()
          .optional(),
        earlyDecision: z.enum(["qualify", "disqualify"]).optional(),
      })
      .strict()
      .optional(),
    levelTwo: z
      .object({
        vagueFactId: z.string().min(1).nullable(),
        ideas: z.array(z.string()).max(IDEAS_PER_REPLY).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.ruleVersion !== "pedagogy-v2") return;
    for (const field of ["failureCodes", "evidenceIds"] as const) {
      if (!value[field])
        context.addIssue({
          code: "custom",
          path: [field],
          message: "Versioned assessment metadata required.",
        });
    }
  });
export const simulationJourneySchema = z
  .object({
    id: z.string(),
    userId: z.string(),
    version: z.number().int().nonnegative(),
    currentLevel: z.number().int().min(0).max(5),
    phase: gamePhaseSchema,
    bossFightsUnlocked: z.record(z.string(), z.boolean()),
    recoveryWinsNeeded: z.number().int().nonnegative(),
    warmupCompletedLevels: z.array(z.number().int().min(1).max(5)).optional(),
    consecutiveSimulationWins: z.number().int().nonnegative(),
    completedLevels: z.array(z.number().int().min(0).max(5)),
  })
  .strict();
export const simulationTurnResultSchema = z
  .object({
    requestId: z.string().uuid(),
    attempt: attemptViewSchema,
    journey: simulationJourneySchema,
    evaluation: simulationEvaluationSchema,
  })
  .strict();
