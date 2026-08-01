import { NextResponse } from "next/server";
import { z } from "zod";
import { demoJourney } from "@/constants/demo";
import { applyOutcomeToJourney, resolveSimulationJourneyState } from "@/helpers/game/pedagogy";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";
import { simulateLeadResponse } from "@/lib/ai/simulator";
import { getPrimaryAiModelName } from "@/lib/ai/model";
import { createXapiStatement } from "@/lib/telemetry/xapi";
import { createTelemetryRecord } from "@/lib/telemetry/xapi";
import { authRouteErrorResponse, requireRouteActor } from "@/lib/auth/route-guard";
import type { CurrentActor } from "@/lib/auth/current-user";
import {
  completeSimulationSession,
  ensureSimulationSession,
  getOrCreateUserJourney,
  getTenantConfig,
  hasRecordedAiUsageForSession,
  saveUserJourney,
} from "@/lib/supabase/store";
import { persistAiUsage, persistTelemetryRecord } from "@/lib/telemetry/store";
import type { CrmState, GameLevelId } from "@/types/domain";

const requestSchema = z.object({
  message: z.string().min(1),
  levelId: z.coerce.number().min(0).max(5).optional(),
  phase: z.enum(["briefing", "warmup", "simulation", "boss"]).default("simulation"),
  sessionId: z.string().uuid(),
  currentPatience: z.number().min(0).max(100).optional(),
  crmState: z
    .object({
      company: z.string().optional(),
      contactName: z.string().optional(),
      authority: z.string().optional(),
      pain: z.string().optional(),
      budget: z.string().optional(),
      timing: z.string().optional(),
      nextStep: z.string().optional(),
      scheduledAt: z.string().optional(),
      notes: z.string().optional(),
    })
    .optional(),
  journey: z.unknown().optional(),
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

  let actor: CurrentActor;

  try {
    actor = await requireRouteActor("sdr");
  } catch (error) {
    const response = authRouteErrorResponse(error);
    if (response) return response;
    throw error;
  }

  const storedJourney = await getOrCreateUserJourney(actor);
  const state = resolveSimulationJourneyState({
    demoMode: actor.demoMode,
    storedJourney,
    requestedJourney: parsed.data.journey,
    requestedLevelId:
      parsed.data.levelId === undefined ? undefined : (parsed.data.levelId as GameLevelId),
    requestedPhase: parsed.data.phase,
    fallbackJourney: demoJourney,
  });

  if (!state.ok) {
    return NextResponse.json({ error: state.error }, { status: state.status });
  }

  const { journey, levelId, phase } = state;
  const alreadyProcessed = await hasRecordedAiUsageForSession(actor, parsed.data.sessionId);

  if (alreadyProcessed) {
    return NextResponse.json(
      { error: "Sessão de simulação já processada. Gere uma nova tentativa." },
      { status: 409 }
    );
  }

  const tenantConfig = await getTenantConfig(actor);

  const startedAt = performance.now();
  const encoder = new TextEncoder();
  const currentPatience = parsed.data.currentPatience ?? 70;
  const personaContext = buildSimulationPersonaContext({
    tenantId: actor.tenant.id,
    userId: actor.user.id,
    sessionId: parsed.data.sessionId,
    levelId,
    phase,
    journey,
  });
  const sessionPersistence = await ensureSimulationSession(actor, {
    sessionId: parsed.data.sessionId,
    levelId,
    phase,
    currentPatience,
    crmState: parsed.data.crmState,
    attemptSeed: personaContext.attemptSeed,
    personaContext,
  });

  if (sessionPersistence.mode === "failed") {
    return NextResponse.json({ error: sessionPersistence.error }, { status: 500 });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const appTtfbMs = Math.round(performance.now() - startedAt);
      controller.enqueue(
        sse("meta", { ttfbMs: appTtfbMs, mode: actor.demoMode ? "demo" : "live" }, encoder)
      );

      let streamedLeadText = "";
      const evaluation = await simulateLeadResponse(
        {
          tenant: actor.tenant,
          tenantConfig,
          user: actor.user,
          journey,
          levelId,
          phase,
          sessionId: parsed.data.sessionId,
          message: parsed.data.message,
          currentPatience,
          crmState: parsed.data.crmState as Partial<CrmState> | undefined,
        },
        {
          onPartial(partial) {
            if (!partial.leadReplyText) {
              return;
            }

            if (partial.leadReplyText.startsWith(streamedLeadText)) {
              const delta = partial.leadReplyText.slice(streamedLeadText.length);
              if (delta) {
                controller.enqueue(sse("token", { text: delta }, encoder));
              }
            } else {
              controller.enqueue(sse("replace", { text: partial.leadReplyText }, encoder));
            }

            streamedLeadText = partial.leadReplyText;
          },
          personaContext,
        }
      );
      const modelLatencyMs = Math.round(performance.now() - startedAt);
      const finalEvaluation = {
        ...evaluation,
        ttfbMs: appTtfbMs,
        modelLatencyMs,
      };
      const usagePersistence = await persistAiUsage({
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        sessionId: parsed.data.sessionId,
        model: finalEvaluation.modelUsed ?? getPrimaryAiModelName(),
        promptTokens: finalEvaluation.promptTokens,
        completionTokens: finalEvaluation.completionTokens,
        estimatedCostUsd: finalEvaluation.estimatedCostUsd,
        ttfbMs: appTtfbMs,
      });

      if (usagePersistence.mode === "failed") {
        controller.enqueue(sse("error", { error: usagePersistence.error }, encoder));
        controller.close();
        return;
      }

      const nextJourney = applyOutcomeToJourney(journey, levelId, finalEvaluation);
      const journeyPersistence = await saveUserJourney(actor, nextJourney);
      const sessionCompletion = await completeSimulationSession(actor, {
        sessionId: parsed.data.sessionId,
        currentPatience: finalEvaluation.currentPatience,
        status: finalEvaluation.gameOver
          ? "game_over"
          : finalEvaluation.levelCompleted
            ? "completed"
            : "active",
        crmState: parsed.data.crmState,
      });
      if (streamedLeadText) {
        if (finalEvaluation.leadReplyText.startsWith(streamedLeadText)) {
          const remainingText = finalEvaluation.leadReplyText.slice(streamedLeadText.length);
          if (remainingText) {
            controller.enqueue(sse("token", { text: remainingText }, encoder));
          }
        } else if (finalEvaluation.leadReplyText !== streamedLeadText) {
          controller.enqueue(sse("replace", { text: finalEvaluation.leadReplyText }, encoder));
        }
      } else {
        const words = finalEvaluation.leadReplyText.split(/(\s+)/);

        for (const word of words) {
          controller.enqueue(sse("token", { text: word }, encoder));
          await delay(12);
        }
      }

      const telemetry = finalEvaluation.telemetryVerbs.map((verbId) =>
        createXapiStatement({
          tenantId: actor.tenant.id,
          userId: actor.user.id,
          sessionId: parsed.data.sessionId,
          actorName: actor.user.fullName,
          verbId,
          verbDisplay: verbId.replaceAll("-", " "),
          objectId: `level-${levelId}-${phase}`,
          objectName: `Nível ${levelId} ${phase}`,
          levelId,
          phase,
          success: !finalEvaluation.gameOver,
          score: finalEvaluation.currentPatience / 100,
          extensions: {
            patienceDelta: finalEvaluation.patienceDelta,
            patience: finalEvaluation.currentPatience,
            technique: finalEvaluation.techniqueIdentified,
            ttfbMs: appTtfbMs,
            modelLatencyMs,
            promptTokens: finalEvaluation.promptTokens,
            completionTokens: finalEvaluation.completionTokens,
            totalTokens: finalEvaluation.totalTokens,
            estimatedCostUsd: finalEvaluation.estimatedCostUsd,
            aiFallbackReason: finalEvaluation.aiFallbackReason,
            aiFailureModels: finalEvaluation.aiFailureModels,
            attemptSeed: personaContext.attemptSeed,
            persona: personaContext.persona.name,
            personaMood: personaContext.persona.mood,
            bossTitle: personaContext.bossContext?.title,
          },
        })
      );
      const records = telemetry.map((statement) =>
        createTelemetryRecord({
          tenantId: actor.tenant.id,
          userId: actor.user.id,
          sessionId: parsed.data.sessionId,
          statement,
        })
      );
      const persistence = await Promise.all(records.map(persistTelemetryRecord));
      controller.enqueue(
        sse(
          "final",
          {
            evaluation: finalEvaluation,
            journey: nextJourney,
            telemetry,
            persistence,
            usagePersistence,
            journeyPersistence,
            sessionPersistence,
            sessionCompletion,
          },
          encoder
        )
      );
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function sse(event: string, data: unknown, encoder: TextEncoder) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
