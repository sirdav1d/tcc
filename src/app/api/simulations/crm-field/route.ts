import { NextResponse } from "next/server";
import { z } from "zod";
import { demoJourney } from "@/constants/demo";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import {
  ensureSimulationSession,
  getOrCreateUserJourney,
} from "@/lib/supabase/store";
import { resolveSimulationJourneyState } from "@/helpers/game/pedagogy";
import { CRM_FIELD_LABELS, getRequiredCrmFields } from "@/helpers/game/crm";
import { createTelemetryRecord, createXapiStatement } from "@/lib/telemetry/xapi";
import { persistTelemetryRecord } from "@/lib/telemetry/store";
import type { CrmState, GameLevelId } from "@/types/domain";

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

const crmValueSchema = z.string().max(5000).optional();
const crmStateSchema = z.object({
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

const requestSchema = z.object({
  sessionId: z.string().uuid(),
  levelId: z.coerce.number().min(4).max(5),
  phase: z.enum(["simulation", "boss"]),
  currentPatience: z.number().min(0).max(100),
  field: crmFieldSchema,
  valueLength: z.number().int().min(0).max(5000),
  crmState: crmStateSchema,
});

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload inválido", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const actor = await requireRouteActor("sdr");
    const storedJourney = await getOrCreateUserJourney(actor);
    const levelId = parsed.data.levelId as GameLevelId;
    const state = resolveSimulationJourneyState({
      demoMode: actor.demoMode,
      storedJourney,
      requestedLevelId: levelId,
      requestedPhase: parsed.data.phase,
      fallbackJourney: demoJourney,
    });

    if (!state.ok) {
      return NextResponse.json({ error: state.error }, { status: state.status });
    }

    if (state.levelId !== levelId || state.phase !== parsed.data.phase) {
      return NextResponse.json(
        { error: "Estado da jornada não permite telemetria desse campo CRM." },
        { status: 409 }
      );
    }

    const crmState = parsed.data.crmState as Partial<CrmState>;
    const valueLength = crmState[parsed.data.field]?.trim().length ?? 0;
    const sessionPersistence = await ensureSimulationSession(actor, {
      sessionId: parsed.data.sessionId,
      levelId,
      phase: parsed.data.phase,
      currentPatience: parsed.data.currentPatience,
      crmState,
    });

    if (sessionPersistence.mode === "failed") {
      return NextResponse.json({ error: sessionPersistence.error }, { status: 500 });
    }

    const required = (getRequiredCrmFields(levelId) as readonly string[]).includes(
      parsed.data.field
    );
    const completed = valueLength > 0;
    const scheduledCloserMeeting =
      levelId === 5 && parsed.data.field === "scheduledAt" && completed;
    const telemetry = createXapiStatement({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: parsed.data.sessionId,
      actorName: actor.user.fullName,
      verbId: scheduledCloserMeeting
        ? "scheduled-closer-meeting"
        : completed
          ? "filled-crm-field"
          : "cleared-crm-field",
      verbDisplay: scheduledCloserMeeting
        ? "agendou reunião com closer"
        : completed
          ? "preencheu campo CRM"
          : "limpou campo CRM",
      objectId: `crm-field-${parsed.data.field}`,
      objectName: `Campo CRM: ${CRM_FIELD_LABELS[parsed.data.field]}`,
      levelId,
      phase: parsed.data.phase,
      success: completed || !required,
      score: completed ? 1 : 0,
      extensions: {
        field: parsed.data.field,
        fieldLabel: CRM_FIELD_LABELS[parsed.data.field],
        required,
        completed,
        valueLength,
        rawValueStoredInTelemetry: false,
      },
    });
    const record = createTelemetryRecord({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: parsed.data.sessionId,
      statement: telemetry,
    });
    const telemetryPersistence = await persistTelemetryRecord(record);

    return NextResponse.json({
      telemetry,
      sessionPersistence,
      telemetryPersistence,
    });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
