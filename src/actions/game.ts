"use server";

import { revalidatePath } from "next/cache";
import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import { LEVELS } from "@/helpers/game/levels";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES, LEVEL_ZERO_METHODOLOGY_CARDS } from "@/constants/level-zero";
import { hasReviewedLearningCards, scoreLevelZeroMatches } from "@/helpers/game/level-zero";
import { completeLevelZeroJourney } from "@/helpers/game/pedagogy";
import {
  actionErrorResult,
  actionValidationError,
  requireActionActor,
} from "@/lib/auth/action-guard";
import { getOrCreateUserJourney } from "@/lib/supabase/read-store";
import { completeLevelZero, saveUserJourney } from "@/lib/supabase/mutation-store";
import { createXapiStatement } from "@/lib/telemetry/xapi";
import {
  completeLevelZeroPayloadSchema,
  setPhasePayloadSchema,
} from "@/lib/validation/simulation";
import type { GameLevelId } from "@/types/domain";

export async function completeLevelZeroAction(input: unknown) {
  const parsed = completeLevelZeroPayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  if (!isLevelZeroComplete(parsed.data)) {
    return { ok: false as const, error: "Revise os fundamentos e resolva as situações da prática para concluir o Nível 0." };
  }

  try {
    const actor = await requireActionActor("sdr");
    const journey = await getOrCreateUserJourney(actor);

    if (journey.currentLevel !== 0 || journey.completedLevels.includes(0)) {
      return { ok: true as const, journey, alreadyCompleted: true as const };
    }

    const nextJourney = completeLevelZeroJourney(journey);
    const telemetry = buildLevelZeroTelemetry(actor, parsed.data.sessionId, scoreLevelZeroMatches(parsed.data.answers));
    const persistence = await completeLevelZero({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: parsed.data.sessionId,
      journey: nextJourney,
      telemetry,
    });

    if (persistence.mode === "failed") {
      return { ok: false as const, error: "Falha ao concluir o Nível 0." };
    }

    revalidatePath("/sdr");
    return { ok: true as const, journey: nextJourney, telemetry, persistence };
  } catch (error) {
    return actionErrorResult(error, "Falha ao concluir o Nível 0.");
  }
}

export async function setPhaseAction(input: unknown) {
  const parsed = setPhasePayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("sdr");
    const journey = await getOrCreateUserJourney(actor);
    const levelId = parsed.data.levelId as GameLevelId;
    const adminLevelOverride = actor.user.role === "admin" && levelId > 0;
    const error = validatePhaseChange(
      journey.currentLevel,
      journey.bossFightsUnlocked,
      levelId,
      parsed.data.phase,
      adminLevelOverride
    );
    if (error) return { ok: false as const, error };

    const nextJourney = {
      ...journey,
      currentLevel: adminLevelOverride ? levelId : journey.currentLevel,
      phase: parsed.data.phase,
    };
    const persistence = await saveUserJourney(actor, nextJourney);
    if (persistence.mode === "failed") {
      return { ok: false as const, error: "Falha ao salvar fase da jornada." };
    }

    revalidatePath("/sdr");
    return { ok: true as const, journey: nextJourney, persistence };
  } catch (error) {
    return actionErrorResult(error, "Falha ao mudar fase da jornada.");
  }
}

function isLevelZeroComplete(input: {
  reviewedDiscCards: string[];
  reviewedMethodologyCards: string[];
  answers: Record<string, string>;
}) {
  return (
    hasReviewedLearningCards(input.reviewedDiscCards, LEVEL_ZERO_FLASHCARDS) &&
    hasReviewedLearningCards(input.reviewedMethodologyCards, LEVEL_ZERO_METHODOLOGY_CARDS) &&
    scoreLevelZeroMatches(input.answers) === LEVEL_ZERO_MATCHES.length
  );
}

function validatePhaseChange(
  currentLevel: GameLevelId,
  bossFightsUnlocked: Record<GameLevelId, boolean>,
  requestedLevel: GameLevelId,
  requestedPhase: "briefing" | "warmup" | "simulation" | "boss",
  canOverrideLevel = false
) {
  if (requestedLevel !== currentLevel && !canOverrideLevel) {
    return "Nível solicitado diferente da jornada persistida.";
  }

  if (requestedPhase !== "boss") return null;
  if (!LEVELS[requestedLevel].hasBossFight) return "Este nível não possui boss fight.";
  if (!bossFightsUnlocked[requestedLevel]) return "Boss fight bloqueada pela jornada atual.";
  return null;
}

function buildLevelZeroTelemetry(
  actor: Awaited<ReturnType<typeof requireActionActor>>,
  sessionId: string,
  matchScore: number
) {
  const flashcards = LEVEL_ZERO_FLASHCARDS.map((flashcard) =>
    createXapiStatement({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId,
      actorName: actor.user.fullName,
      verbId: "reviewed-flashcard",
      verbDisplay: "revisou flashcard",
      objectId: `level-0-flashcard-${flashcard.id}`,
      objectName: `Flashcard Nível 0: ${flashcard.title}`,
      levelId: 0,
      phase: "warmup",
      extensions: { flashcardId: flashcard.id, assessmentAiUsed: false },
    })
  );
  const completion = createXapiStatement({
    tenantId: actor.tenant.id,
    userId: actor.user.id,
    sessionId,
    actorName: actor.user.fullName,
    verbId: "completed-level-zero",
    verbDisplay: "concluiu nível zero",
    objectId: "level-0-foundations",
    objectName: "Nível 0 Fundamentos",
    levelId: 0,
    phase: "warmup",
    success: true,
    score: matchScore / LEVEL_ZERO_MATCHES.length,
    extensions: {
      flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
      matchScore,
      matchTotal: LEVEL_ZERO_MATCHES.length,
      methodology: SALES_FRAMEWORK,
      evidenceVersion: "level-zero-bant-v1",
      crmPracticed: true,
      initialPatience: INITIAL_LEAD_PATIENCE,
      assessmentAiUsed: false,
    },
  });

  return [...flashcards, completion];
}
