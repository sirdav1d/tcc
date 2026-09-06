import { demoJourney } from "@/constants/demo";
import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
import { applyOutcomeToJourney, resolveSimulationJourneyState } from "@/helpers/game/pedagogy";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";
import { getPrimaryAiModelName } from "@/lib/ai/model";
import { simulateLeadResponse } from "@/lib/ai/simulator";
import type { CurrentActor } from "@/lib/auth/current-user";
import {
  commitSimulationOutcome,
  ensureSimulationSession,
} from "@/lib/supabase/mutation-store";
import {
  getOrCreateUserJourney,
  getTenantConfig,
  hasRecordedAiUsageForSession,
} from "@/lib/supabase/read-store";
import { createXapiStatement } from "@/lib/telemetry/xapi";
import type {
  CrmState,
  GameLevelId,
  GamePhase,
  SimulationEvaluation,
  TenantConfig,
  UserJourney,
} from "@/types/domain";

export type SimulationTurnInput = {
  message: string;
  levelId?: number;
  phase: GamePhase;
  sessionId: string;
  currentPatience?: number;
  crmState?: Partial<CrmState>;
  journey?: unknown;
};

type PersistenceResult =
  | { mode: "demo" }
  | { mode: "persisted" }
  | { mode: "failed"; error: string };

export type SimulationTurnDependencies = {
  getOrCreateUserJourney: (actor: CurrentActor) => Promise<UserJourney>;
  getTenantConfig: (actor: CurrentActor) => Promise<TenantConfig>;
  hasRecordedAiUsageForSession: (actor: CurrentActor, sessionId: string) => Promise<boolean>;
  ensureSimulationSession: (
    actor: CurrentActor,
    input: {
      sessionId: string;
      levelId: GameLevelId;
      phase: GamePhase;
      currentPatience: number;
      crmState?: Partial<CrmState>;
      attemptSeed?: string;
      personaContext?: ReturnType<typeof buildSimulationPersonaContext>;
    }
  ) => Promise<PersistenceResult>;
  simulateLeadResponse: typeof simulateLeadResponse;
  commitSimulationOutcome: (input: {
    tenantId: string;
    userId: string;
    sessionId: string;
    journey: Pick<
      UserJourney,
      | "currentLevel"
      | "phase"
      | "bossFightsUnlocked"
      | "recoveryWinsNeeded"
      | "consecutiveSimulationWins"
      | "completedLevels"
    >;
    session: {
      phase: GamePhase;
      currentPatience: number;
      status: "active" | "completed" | "game_over";
      crmState?: Partial<CrmState>;
      attemptSeed: string;
      personaContext: ReturnType<typeof buildSimulationPersonaContext>;
      completedAt?: string;
    };
    usage: Record<string, unknown>;
    telemetry: unknown[];
  }) => Promise<PersistenceResult>;
  getPrimaryAiModelName: () => string;
  now: () => number;
};

type PreparedSimulationTurn = {
  kind: "ready";
  actor: CurrentActor;
  input: SimulationTurnInput;
  journey: UserJourney;
  tenantConfig: TenantConfig;
  levelId: GameLevelId;
  phase: GamePhase;
  currentPatience: number;
  personaContext: ReturnType<typeof buildSimulationPersonaContext>;
  sessionPersistence: PersistenceResult;
  startedAt: number;
};

type RejectedSimulationTurn = {
  kind: "http-error";
  status: number;
  error: string;
};

export type PreparedSimulationTurnResult = PreparedSimulationTurn | RejectedSimulationTurn;

export type CompletedSimulationTurn = {
  kind: "committed";
  evaluation: SimulationEvaluation;
  journey: UserJourney;
  telemetry: ReturnType<typeof createXapiStatement>[];
  persistence: PersistenceResult;
  sessionPersistence: PersistenceResult;
};

export type SimulationTurnResult = CompletedSimulationTurn | { kind: "error"; error: string };

const defaultDependencies: SimulationTurnDependencies = {
  getOrCreateUserJourney,
  getTenantConfig,
  hasRecordedAiUsageForSession,
  ensureSimulationSession,
  simulateLeadResponse,
  commitSimulationOutcome,
  getPrimaryAiModelName,
  now: () => performance.now(),
};

export async function prepareSimulationTurn(
  turn: { actor: CurrentActor; input: SimulationTurnInput },
  dependencies: SimulationTurnDependencies = defaultDependencies
): Promise<PreparedSimulationTurnResult> {
  const startedAt = dependencies.now();
  const [storedJourney, tenantConfig, alreadyProcessed] = await Promise.all([
    dependencies.getOrCreateUserJourney(turn.actor),
    dependencies.getTenantConfig(turn.actor),
    dependencies.hasRecordedAiUsageForSession(turn.actor, turn.input.sessionId),
  ]);
  const state = resolveSimulationJourneyState({
    demoMode: turn.actor.demoMode,
    storedJourney,
    requestedJourney: turn.input.journey,
    requestedLevelId: turn.input.levelId as GameLevelId | undefined,
    requestedPhase: turn.input.phase,
    fallbackJourney: demoJourney,
  });

  if (!state.ok) return { kind: "http-error", status: state.status, error: state.error };
  if (alreadyProcessed) {
    return {
      kind: "http-error",
      status: 409,
      error: "Sessão de simulação já processada. Gere uma nova tentativa.",
    };
  }

  const currentPatience = turn.input.currentPatience ?? INITIAL_LEAD_PATIENCE;
  const personaContext = buildSimulationPersonaContext({
    tenantId: turn.actor.tenant.id,
    userId: turn.actor.user.id,
    sessionId: turn.input.sessionId,
    levelId: state.levelId,
    phase: state.phase,
    journey: state.journey,
  });
  const sessionPersistence = await dependencies.ensureSimulationSession(turn.actor, {
    sessionId: turn.input.sessionId,
    levelId: state.levelId,
    phase: state.phase,
    currentPatience,
    crmState: turn.input.crmState,
    attemptSeed: personaContext.attemptSeed,
    personaContext,
  });

  if (sessionPersistence.mode === "failed") {
    return { kind: "http-error", status: 500, error: sessionPersistence.error };
  }

  return {
    kind: "ready",
    actor: turn.actor,
    input: turn.input,
    journey: state.journey,
    tenantConfig,
    levelId: state.levelId,
    phase: state.phase,
    currentPatience,
    personaContext,
    sessionPersistence,
    startedAt,
  };
}

export async function runSimulationTurn(
  prepared: PreparedSimulationTurn,
  dependencies: SimulationTurnDependencies = defaultDependencies,
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>,
  abortSignal?: AbortSignal
): Promise<SimulationTurnResult> {
  throwIfAborted(abortSignal);
  const ttfbMs = Math.round(dependencies.now() - prepared.startedAt);
  const evaluation = await dependencies.simulateLeadResponse(
    {
      tenant: prepared.actor.tenant,
      tenantConfig: prepared.tenantConfig,
      user: prepared.actor.user,
      journey: prepared.journey,
      levelId: prepared.levelId,
      phase: prepared.phase,
      sessionId: prepared.input.sessionId,
      message: prepared.input.message,
      currentPatience: prepared.currentPatience,
      crmState: prepared.input.crmState,
    },
    { onPartial, personaContext: prepared.personaContext, abortSignal, actor: prepared.actor }
  );
  throwIfAborted(abortSignal);
  const modelLatencyMs = Math.round(dependencies.now() - prepared.startedAt);
  const finalEvaluation = {
    ...evaluation,
    ttfbMs: evaluation.ttfbMs ?? ttfbMs,
    modelLatencyMs,
  };
  const journey = applyOutcomeToJourney(prepared.journey, prepared.levelId, finalEvaluation);
  const telemetry = buildSimulationTelemetry(prepared, finalEvaluation);
  const status = resolveSessionStatus(finalEvaluation);
  const persistence = await dependencies.commitSimulationOutcome({
    tenantId: prepared.actor.tenant.id,
    userId: prepared.actor.user.id,
    sessionId: prepared.input.sessionId,
    journey,
    session: {
      phase: prepared.phase,
      currentPatience: finalEvaluation.currentPatience,
      status,
      crmState: prepared.input.crmState,
      attemptSeed: prepared.personaContext.attemptSeed,
      personaContext: prepared.personaContext,
      completedAt: status === "active" ? undefined : new Date().toISOString(),
    },
    usage: buildUsagePayload(finalEvaluation, dependencies.getPrimaryAiModelName()),
    telemetry,
  });

  if (persistence.mode === "failed") return { kind: "error", error: persistence.error };

  return {
    kind: "committed",
    evaluation: finalEvaluation,
    journey,
    telemetry,
    persistence,
    sessionPersistence: prepared.sessionPersistence,
  };
}

function throwIfAborted(abortSignal: AbortSignal | undefined) {
  if (!abortSignal?.aborted) return;
  throw abortSignal.reason ?? new DOMException("Simulation request was aborted.", "AbortError");
}

function buildSimulationTelemetry(
  prepared: PreparedSimulationTurn,
  evaluation: SimulationEvaluation
) {
  return evaluation.telemetryVerbs.map((verbId) =>
    createXapiStatement({
      tenantId: prepared.actor.tenant.id,
      userId: prepared.actor.user.id,
      sessionId: prepared.input.sessionId,
      actorName: prepared.actor.user.fullName,
      verbId,
      verbDisplay: verbId.replaceAll("-", " "),
      objectId: `level-${prepared.levelId}-${prepared.phase}`,
      objectName: `Nível ${prepared.levelId} ${prepared.phase}`,
      levelId: prepared.levelId,
      phase: prepared.phase,
      success: !evaluation.gameOver,
      score: evaluation.currentPatience / 100,
      extensions: {
        patienceDelta: evaluation.patienceDelta,
        patience: evaluation.currentPatience,
        technique: evaluation.techniqueIdentified,
        ttfbMs: evaluation.ttfbMs,
        modelLatencyMs: evaluation.modelLatencyMs,
        promptTokens: evaluation.promptTokens,
        completionTokens: evaluation.completionTokens,
        totalTokens: evaluation.totalTokens,
        estimatedCostUsd: evaluation.estimatedCostUsd,
        aiFallbackReason: evaluation.aiFallbackReason,
        aiFailureModels: evaluation.aiFailureModels,
        attemptSeed: prepared.personaContext.attemptSeed,
        persona: prepared.personaContext.persona.name,
        personaMood: prepared.personaContext.persona.mood,
        bossTitle: prepared.personaContext.bossContext?.title,
      },
    })
  );
}

function buildUsagePayload(evaluation: SimulationEvaluation, fallbackModel: string) {
  if (evaluation.usageAccounted || evaluation.modelUsed === "deterministic-fallback") {
    return { provider: "accounting-marker", model: "simulation-commit", prompt_tokens: 0,
      completion_tokens: 0, estimated_cost_usd: 0, ttfb_ms: null };
  }
  const modelName = evaluation.modelUsed ?? fallbackModel;
  const [provider, ...modelParts] = modelName.split("/");

  return {
    provider: modelParts.length > 0 ? provider : "groq",
    model: modelParts.length > 0 ? modelParts.join("/") : modelName,
    prompt_tokens: evaluation.promptTokens ?? 0,
    completion_tokens: evaluation.completionTokens ?? 0,
    estimated_cost_usd: evaluation.estimatedCostUsd ?? 0,
    ttfb_ms: evaluation.ttfbMs,
  };
}

function resolveSessionStatus(evaluation: SimulationEvaluation) {
  if (evaluation.gameOver) return "game_over" as const;
  return evaluation.levelCompleted ? ("completed" as const) : ("active" as const);
}
