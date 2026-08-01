import { NextResponse } from "next/server";
import { z } from "zod";
import { LEVELS } from "@/helpers/game/levels";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import {
  completeSimulationSession,
  ensureSimulationSession,
  getOrCreateUserJourney,
  saveUserJourney,
} from "@/lib/supabase/store";
import { completeLevelZeroJourney } from "@/helpers/game/pedagogy";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES } from "@/helpers/game/level-zero";
import { createTelemetryRecord, createXapiStatement } from "@/lib/telemetry/xapi";
import { persistTelemetryRecord } from "@/lib/telemetry/store";
import type { GameLevelId } from "@/types/domain";

const phaseSchema = z.enum(["briefing", "warmup", "simulation", "boss"]);

const updateSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("complete-level-zero"),
    sessionId: z.string().uuid(),
    flashcardsReviewed: z.number().int().min(0).max(LEVEL_ZERO_FLASHCARDS.length),
    matchScore: z.number().int().min(0).max(LEVEL_ZERO_MATCHES.length),
  }),
  z.object({
    action: z.literal("set-phase"),
    levelId: z.coerce.number().min(0).max(5),
    phase: phaseSchema,
  }),
]);

export async function GET() {
  try {
    const actor = await requireRouteActor("sdr");
    const journey = await getOrCreateUserJourney(actor);

    return NextResponse.json({
      levels: LEVELS,
      journey,
      user: actor.user,
      demoMode: actor.demoMode,
    });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload inválido", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (
    parsed.data.action === "complete-level-zero" &&
    (parsed.data.flashcardsReviewed !== LEVEL_ZERO_FLASHCARDS.length ||
      parsed.data.matchScore !== LEVEL_ZERO_MATCHES.length)
  ) {
    return NextResponse.json(
      { error: "Nível 0 exige revisar todos os fundamentos e acertar o matching." },
      { status: 422 }
    );
  }

  try {
    const actor = await requireRouteActor("sdr");
    const journey = await getOrCreateUserJourney(actor);

    if (parsed.data.action === "set-phase") {
      const levelId = parsed.data.levelId as GameLevelId;
      const level = LEVELS[levelId];

      if (levelId !== journey.currentLevel) {
        return NextResponse.json(
          { error: "Nível solicitado diferente da jornada persistida." },
          { status: 409 }
        );
      }

      if (parsed.data.phase === "boss") {
        if (!level.hasBossFight) {
          return NextResponse.json(
            { error: "Este nível não possui boss fight." },
            { status: 400 }
          );
        }

        if (!journey.bossFightsUnlocked[levelId]) {
          return NextResponse.json(
            { error: "Boss fight bloqueada pela jornada atual." },
            { status: 423 }
          );
        }
      }

      const nextJourney = {
        ...journey,
        phase: parsed.data.phase,
      };
      const journeyPersistence = await saveUserJourney(actor, nextJourney);

      if (journeyPersistence.mode === "failed") {
        return NextResponse.json(
          { error: `Falha ao salvar fase da jornada: ${journeyPersistence.error}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        levels: LEVELS,
        journey: nextJourney,
        journeyPersistence,
      });
    }

    const levelZeroCompletion = parsed.data;

    if (journey.currentLevel !== 0 || journey.completedLevels.includes(0)) {
      return NextResponse.json({
        levels: LEVELS,
        journey,
        alreadyCompleted: true,
      });
    }

    const nextJourney = completeLevelZeroJourney(journey);
    const sessionPersistence = await ensureSimulationSession(actor, {
      sessionId: levelZeroCompletion.sessionId,
      levelId: 0,
      phase: "warmup",
      currentPatience: 70,
      crmState: {},
    });

    if (sessionPersistence.mode === "failed") {
      return NextResponse.json(
        { error: `Falha ao criar sessão do Nível 0: ${sessionPersistence.error}` },
        { status: 500 }
      );
    }

    const journeyPersistence = await saveUserJourney(actor, nextJourney);

    if (journeyPersistence.mode === "failed") {
      return NextResponse.json(
        { error: `Falha ao salvar jornada do Nível 0: ${journeyPersistence.error}` },
        { status: 500 }
      );
    }

    const sessionCompletionPersistence = await completeSimulationSession(actor, {
      sessionId: levelZeroCompletion.sessionId,
      currentPatience: 70,
      status: "completed",
      crmState: {},
    });

    if (sessionCompletionPersistence.mode === "failed") {
      return NextResponse.json(
        { error: `Falha ao concluir sessão do Nível 0: ${sessionCompletionPersistence.error}` },
        { status: 500 }
      );
    }

    const flashcardTelemetry = LEVEL_ZERO_FLASHCARDS.map((flashcard) =>
      createXapiStatement({
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        sessionId: levelZeroCompletion.sessionId,
        actorName: actor.user.fullName,
        verbId: "answered-flashcard",
        verbDisplay: "respondeu flashcard",
        objectId: `level-0-flashcard-${flashcard.id}`,
        objectName: `Flashcard Nível 0: ${flashcard.title}`,
        levelId: 0,
        phase: "warmup",
        success: true,
        score: 1,
        extensions: {
          flashcardId: flashcard.id,
          aiUsed: false,
        },
      })
    );
    const completionTelemetry = createXapiStatement({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId: levelZeroCompletion.sessionId,
      actorName: actor.user.fullName,
      verbId: "completed-level-zero",
      verbDisplay: "concluiu nível zero",
      objectId: "level-0-foundations",
      objectName: "Nível 0 Fundamentos",
      levelId: 0,
      phase: "warmup",
      success: nextJourney.currentLevel >= 1,
      score: levelZeroCompletion.matchScore / LEVEL_ZERO_MATCHES.length,
      extensions: {
        flashcardsReviewed: levelZeroCompletion.flashcardsReviewed,
        matchScore: levelZeroCompletion.matchScore,
        matchTotal: LEVEL_ZERO_MATCHES.length,
        aiUsed: false,
      },
    });
    const telemetry = [...flashcardTelemetry, completionTelemetry];
    const telemetryPersistence = await Promise.all(
      telemetry.map((statement) =>
        persistTelemetryRecord(
          createTelemetryRecord({
            tenantId: actor.tenant.id,
            userId: actor.user.id,
            sessionId: levelZeroCompletion.sessionId,
            statement,
          })
        )
      )
    );

    const failedTelemetry = telemetryPersistence.find((result) => result.mode === "failed");
    if (failedTelemetry) {
      return NextResponse.json(
        { error: `Falha ao registrar telemetria do Nível 0: ${failedTelemetry.error}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      levels: LEVELS,
      journey: nextJourney,
      telemetry,
      completionTelemetry,
      sessionPersistence,
      sessionCompletionPersistence,
      journeyPersistence,
      telemetryPersistence,
    });
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
