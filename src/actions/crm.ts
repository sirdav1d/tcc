"use server";

import { revalidatePath } from "next/cache";
import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";
import { demoJourney } from "@/constants/demo";
import { CRM_FIELD_LABELS, getRequiredCrmFields } from "@/helpers/game/crm";
import { resolveSimulationJourneyState } from "@/helpers/game/pedagogy";
import {
  actionErrorResult,
  actionValidationError,
  requireActionActor,
} from "@/lib/auth/action-guard";
import { getOrCreateUserJourney } from "@/lib/supabase/read-store";
import {
  ensureSimulationSession,
  recordCrmFieldEvent,
} from "@/lib/supabase/mutation-store";
import { createXapiStatement } from "@/lib/telemetry/xapi";
import { crmFieldPayloadSchema } from "@/lib/validation/simulation";
import type { CrmState, GameLevelId } from "@/types/domain";

export async function recordCrmFieldAction(input: unknown) {
  const parsed = crmFieldPayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("sdr");
    const storedJourney = await getOrCreateUserJourney(actor);
    const levelId = parsed.data.levelId as GameLevelId;
    const state = resolveSimulationJourneyState({
      demoMode: actor.demoMode,
      storedJourney,
      requestedLevelId: levelId,
      requestedPhase: parsed.data.phase,
      fallbackJourney: demoJourney,
    });

    if (!state.ok) return { ok: false as const, error: state.error };
    if (state.levelId !== levelId || state.phase !== parsed.data.phase) {
      return {
        ok: false as const,
        error: "Estado da jornada não permite telemetria desse campo CRM.",
      };
    }

    const crmState = parsed.data.crmState as Partial<CrmState>;
    const sessionPersistence = await ensureSimulationSession(actor, {
      sessionId: parsed.data.sessionId,
      levelId,
      phase: parsed.data.phase,
      currentPatience: INITIAL_LEAD_PATIENCE,
      crmState,
      personaContext: buildSimulationPersonaContext({ tenantId: actor.tenant.id, userId: actor.user.id, sessionId: parsed.data.sessionId, levelId, phase: parsed.data.phase, journey: state.journey }),
    });
    if (sessionPersistence.mode === "failed") {
      return { ok: false as const, error: sessionPersistence.error };
    }

    const valueLength = crmState[parsed.data.field]?.trim().length ?? 0;
    const telemetry = buildCrmFieldTelemetry(
      actor,
      { ...parsed.data, levelId },
      valueLength
    );
    const persistence = await recordCrmFieldEvent({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: parsed.data.sessionId,
      session: {
        phase: parsed.data.phase,
        expectedStateVersion: sessionPersistence.mode === "persisted" ? sessionPersistence.session.stateVersion : 0,
        crmState,
      },
      telemetry: [telemetry],
    });

    if (persistence.mode === "failed") {
      return { ok: false as const, error: "Falha ao registrar campo do CRM." };
    }

    revalidatePath("/sdr");
    return { ok: true as const, telemetry, persistence };
  } catch (error) {
    return actionErrorResult(error, "Falha ao registrar campo do CRM.");
  }
}

function buildCrmFieldTelemetry(
  actor: Awaited<ReturnType<typeof requireActionActor>>,
  input: {
    sessionId: string;
    levelId: GameLevelId;
    phase: "simulation" | "boss";
    field: keyof CrmState;
  },
  valueLength: number
) {
  const required = (getRequiredCrmFields(input.levelId) as readonly string[]).includes(input.field);
  const completed = valueLength > 0;
  const scheduledCloserMeeting = input.levelId === 5 && input.field === "scheduledAt" && completed;

  return createXapiStatement({
    tenantId: actor.tenant.id,
    userId: actor.user.id,
    sessionId: input.sessionId,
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
    objectId: `crm-field-${input.field}`,
    objectName: `Campo CRM: ${CRM_FIELD_LABELS[input.field]}`,
    levelId: input.levelId,
    phase: input.phase,
    success: completed || !required,
    score: completed ? 1 : 0,
    extensions: {
      field: input.field,
      fieldLabel: CRM_FIELD_LABELS[input.field],
      required,
      completed,
      valueLength,
      rawValueStoredInTelemetry: false,
    },
  });
}
