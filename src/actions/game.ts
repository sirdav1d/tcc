"use server";

import { SIMULATOR_PATH } from "@/constants/simulation";
import { revalidatePath } from "next/cache";
import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES, LEVEL_ZERO_METHODOLOGY_CARDS } from "@/constants/level-zero";
import { hasReviewedLearningCards, scoreLevelZeroMatches } from "@/helpers/game/level-zero";
import {
  actionErrorResult,
  actionValidationError,
  requireActionActor,
} from "@/lib/auth/action-guard";
import { getOrCreateUserJourney } from "@/lib/supabase/read-store";
import { completeLevelZeroV2, transitionJourney } from "@/lib/supabase/journey-store";
import { completeWarmup, readJourneyV2 } from "@/lib/supabase/journey-store";
import { gradeWarmup, warmupExplanations } from "@/helpers/game/warmup";
import { submitWarmupSchema } from "@/lib/validation/simulation";
import type { WarmupLevel, WarmupResult } from "@/types/warmup";
import { createXapiStatement } from "@/lib/telemetry/xapi";
import {
  completeLevelZeroPayloadSchema,
  setPhasePayloadSchema,
} from "@/lib/validation/simulation";
import type { GameLevelId } from "@/types/domain";
import type { JourneyMutationResult } from "@/types/journey";

export async function completeLevelZeroAction(input: unknown) {
  const parsed = completeLevelZeroPayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  if (!isLevelZeroComplete(parsed.data)) {
    return { ok: false as const, error: "Revise os fundamentos e resolva as situações da prática para concluir o Nível 0." };
  }

  try {
    const actor = await requireActionActor("sdr");
    const journey = await getOrCreateUserJourney(actor);

    const result = await completeLevelZeroV2(actor, {
      sessionId: parsed.data.sessionId,
      expectedJourneyVersion: journey.version,
      telemetry: buildLevelZeroTelemetry(actor, scoreLevelZeroMatches(parsed.data.answers)),
    });
    return finishJourneyMutation(result);
  } catch (error) {
    return actionErrorResult(error, "Falha ao concluir o Nível 0.");
  }
}

export async function setPhaseAction(input: unknown) {
  const parsed = setPhasePayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("sdr");
    if (parsed.data.adminOverride && actor.user.role !== "admin") {
      return { ok: false as const, error: "Transição não autorizada." };
    }
    const result = await transitionJourney(actor, { ...parsed.data, levelId: parsed.data.levelId as GameLevelId });
    return finishJourneyMutation(result);
  } catch (error) {
    return actionErrorResult(error, "Falha ao mudar fase da jornada.");
  }
}

export async function submitWarmupAction(input:unknown):Promise<WarmupResult> {
  const parsed=submitWarmupSchema.safeParse(input);
  if(!parsed.success) return actionValidationError(parsed.error);
  try {
    const actor=await requireActionActor("sdr");
    const journey=await readJourneyV2(actor);
    const {levelId,answers,expectedJourneyVersion}=parsed.data;
    const completed=journey.warmupCompletedLevels?.includes(levelId as WarmupLevel);
    if(!completed && (journey.currentLevel!==levelId || journey.phase!=="warmup" || journey.version!==expectedJourneyVersion)) {
      return {ok:false,error:"A jornada mudou. Atualize a atividade para continuar.",journey};
    }
    const grade=gradeWarmup(levelId,answers);
    const explanations=warmupExplanations(levelId as WarmupLevel);
    if(!grade.complete || completed) return {ok:true,grade,explanations,journey};
    const result=await completeWarmup(actor,parsed.data);
    if(!result.ok) return {ok:false,error:"A jornada mudou. Atualize a atividade para continuar.",journey:result.journey};
    revalidatePath(SIMULATOR_PATH);
    return {ok:true,grade,explanations,journey:result.journey};
  } catch(error) { return actionErrorResult(error,"Não foi possível avaliar o aquecimento."); }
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

function finishJourneyMutation(result: JourneyMutationResult) {
  if (!result.ok) return { ...result, error: "A jornada mudou. Revise a fase atual e tente novamente." };
  revalidatePath(SIMULATOR_PATH);
  return result;
}

function buildLevelZeroTelemetry(
  actor: Awaited<ReturnType<typeof requireActionActor>>,
  matchScore: number
) {
  const flashcards = LEVEL_ZERO_FLASHCARDS.map((flashcard) =>
    createXapiStatement({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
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
