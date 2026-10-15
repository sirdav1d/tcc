import { nanoid } from "nanoid";
import { z } from "zod";
import type { TelemetryRecord } from "@/types/domain";

const allowedXapiVerbIds = [
  "evaluated-turn",
  "lost-boss-fight",
  "retained-patience",
  "recorded-ai-usage",
  "detected-prompt-injection",
  "lost-patience",
  "answered-superficially",
  "applied-sales-technique",
  "lost-simulation",
  "continued-simulation",
  "won-boss-fight",
  "won-simulation",
  "completed-level",
  "filled-crm-field",
  "cleared-crm-field",
  "scheduled-closer-meeting",
  "answered-flashcard",
  "reviewed-flashcard",
  "completed-level-zero",
] as const;

const xapiSchemaVersion = "xapi-sg-1.0" as const;
const allowedXapiPhases = ["briefing", "warmup", "simulation", "boss"] as const;
const allowedXapiVerbIdSet = new Set<string>(allowedXapiVerbIds);

export type XapiGamePhase = (typeof allowedXapiPhases)[number];

const xapiVerbIdSchema = z.string().refine((verbId) => allowedXapiVerbIdSet.has(verbId), {
  message: "Unsupported xAPI-SG verb id.",
});

const xapiStatementSchema = z.strictObject({
  actor: z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
  }),
  verb: z.strictObject({
    id: xapiVerbIdSchema,
    display: z.string().min(1),
  }),
  object: z.strictObject({
    id: z.string().min(1),
    definition: z.strictObject({
      name: z.string().min(1),
      description: z.string().optional(),
    }),
  }),
  result: z
    .strictObject({
      success: z.boolean().optional(),
      score: z
        .strictObject({
          scaled: z.number().min(0).max(1).optional(),
          raw: z.number().optional(),
        })
        .optional(),
      extensions: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
  context: z.strictObject({
    extensions: z.strictObject({
      tenantId: z.string().trim().min(1),
      userId: z.string().optional(),
      sessionId: z.string().optional(),
      levelId: z.number().int().min(0).max(5).optional(),
      phase: z.enum(allowedXapiPhases).optional(),
      schemaVersion: z.literal(xapiSchemaVersion).optional(),
    }),
  }),
  timestamp: z.string().datetime(),
});

export type XapiStatement = z.infer<typeof xapiStatementSchema>;

export function createXapiStatement(input: {
  tenantId: string;
  userId: string;
  sessionId?: string;
  actorName: string;
  verbId: string;
  verbDisplay: string;
  objectId: string;
  objectName: string;
  levelId?: number;
  phase?: XapiGamePhase;
  success?: boolean;
  score?: number;
  extensions?: Record<string, unknown>;
}): XapiStatement {
  return {
    actor: { id: input.userId, name: input.actorName },
    verb: { id: input.verbId, display: input.verbDisplay },
    object: {
      id: input.objectId,
      definition: { name: input.objectName },
    },
    result: {
      success: input.success,
      score: input.score === undefined ? undefined : { scaled: input.score },
      extensions: input.extensions,
    },
    context: {
      extensions: {
        tenantId: input.tenantId,
        userId: input.userId,
        sessionId: input.sessionId,
        levelId: input.levelId,
        phase: input.phase,
        schemaVersion: xapiSchemaVersion,
      },
    },
    timestamp: new Date().toISOString(),
  };
}

export function validateXapiStatement(payload: unknown) {
  return xapiStatementSchema.safeParse(payload);
}

export function createTelemetryRecord(input: {
  tenantId: string;
  userId: string;
  sessionId: string;
  statement: XapiStatement;
}): TelemetryRecord {
  const parsed = xapiStatementSchema.parse(input.statement);

  return {
    id: nanoid(),
    tenantId: input.tenantId,
    userId: input.userId,
    sessionId: input.sessionId,
    xapiStatement: parsed,
    createdAt: new Date().toISOString(),
  };
}
