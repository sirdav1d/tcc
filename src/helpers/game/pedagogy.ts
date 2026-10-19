import { getLevel, nextLevel } from "@/helpers/game/levels";
import { assessPromptInjection } from "@/helpers/game/prompt-security";
import { evaluateLevelEvidence } from "./evidence";
import { createPedagogyScenario } from "./scenarios";
import { PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION, EVIDENCE_PATIENCE_REWARD, VIOLATION_PATIENCE_PENALTY } from "@/constants/pedagogy";
import { INITIAL_LEAD_PATIENCE, RECOVERY_WINS_REQUIRED } from "@/constants/game";
import type {
  GamePhase,
  GameLevelId,
  SimulationEvaluation,
  SimulationInput,
  UserJourney,
} from "@/types/domain";

export function createInitialJourney(userId: string): UserJourney {
  return {
    version: 0,
    id: `journey-${userId}`,
    userId,
    currentLevel: 0,
    phase: "briefing",
    bossFightsUnlocked: {
      0: false,
      1: false,
      2: false,
      3: false,
      4: false,
      5: false,
    },
    recoveryWinsNeeded: 0,
    consecutiveSimulationWins: 0,
    completedLevels: [],
  };
}

type SimulationJourneyStateInput = {
  demoMode: boolean;
  storedJourney: UserJourney;
  requestedJourney?: unknown;
  requestedLevelId?: GameLevelId;
  requestedPhase?: GamePhase;
  fallbackJourney: UserJourney;
};

type SimulationJourneyStateResolution =
  | {
      ok: true;
      journey: UserJourney;
      levelId: GameLevelId;
      phase: GamePhase;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export function resolveSimulationJourneyState(
  input: SimulationJourneyStateInput
): SimulationJourneyStateResolution {
  if (input.demoMode) {
    const levelId = input.requestedLevelId ?? input.storedJourney.currentLevel;
    const phase = input.requestedPhase ?? input.storedJourney.phase;

    return {
      ok: true,
      journey: normalizeRequestedJourney(input.requestedJourney, input.fallbackJourney, levelId, phase),
      levelId,
      phase,
    };
  }

  if (
    input.requestedLevelId !== undefined &&
    input.requestedLevelId > input.storedJourney.currentLevel
  ) {
    return {
      ok: false,
      status: 409,
      error: "Nível solicitado acima da jornada persistida.",
    };
  }

  const levelId = input.storedJourney.currentLevel;
  const phase = input.storedJourney.phase;

  if (isBossLocked(input.storedJourney, levelId, phase)) {
    return {
      ok: false,
      status: 423,
      error: "Boss fight bloqueada pela jornada atual.",
    };
  }

  return {
    ok: true,
    journey: input.storedJourney,
    levelId,
    phase,
  };
}

export function canTransitionPhase(journey: UserJourney, nextPhase: GamePhase) {
  if (journey.currentLevel === 0) return false;
  if (nextPhase === journey.phase || nextPhase === "briefing" || nextPhase === "warmup") return true;
  if (nextPhase === "simulation") return journey.phase === "warmup" || journey.phase === "boss";
  return journey.phase === "simulation" && getLevel(journey.currentLevel).hasBossFight && journey.bossFightsUnlocked[journey.currentLevel];
}

export function evaluateSdrInput(input: SimulationInput): SimulationEvaluation {
  const text = input.message.trim();
  const promptRisk = assessPromptInjection(text);

  if (promptRisk.detected) {
    const severity = promptRisk.severity === "high" ? "high" : "medium";
    return buildPromptInjectionEvaluation(input, severity);
  }

  return buildEvidenceEvaluation(input);
}

function buildEvidenceEvaluation(input: SimulationInput): SimulationEvaluation {
  const assessment = assessEvidence(input);
  const progress = evidenceProgress(input, assessment);
  const simulationWin = input.phase === "simulation" && progress.completed;
  const levelCompleted = input.phase === "boss" && progress.completed;
  const recovery = projectRecovery(input, simulationWin);
  return { ruleVersion: PEDAGOGY_RULE_VERSION, failureCodes: assessment.failureCodes,
    evidenceIds: assessment.evidence.filter((item) => item.kind === "observed").map((item) => item.id),
    leadReplyText: assessment.reply, patienceDelta: progress.delta,
    currentPatience: progress.currentPatience, techniqueIdentified: PEDAGOGY_RUBRICS[input.levelId].technique,
    feedback: progress.completed ? "Os critérios deste exercício foram demonstrados." : PEDAGOGY_RUBRICS[input.levelId].guidance,
    gameOver: progress.gameOver, levelCompleted, bossUnlocked: (simulationWin && input.journey.recoveryWinsNeeded === 0) || recovery.bossUnlocked,
    recoveryWinsNeeded: recovery.winsNeeded, promptInjectionDetected: false,
    telemetryVerbs: outcomeVerbs(input, { gameOver: progress.gameOver, levelCompleted, simulationWin }) };
}
function assessEvidence(input: SimulationInput) {
  const scenario = input.scenario ?? createPedagogyScenario({ seed: input.sessionId, levelId: input.levelId,
    phase: input.phase === "boss" ? "boss" : "simulation", tenantConfig: input.tenantConfig,
    createdAt: "2026-01-01T00:00:00Z" });
  return evaluateLevelEvidence({ levelId: input.levelId, scenario,
    previousEvidence: input.previousEvidence ?? [], sourceTurnId: input.sourceTurnId ?? input.sessionId,
    message: input.message, crm: input.crmState });
}
function evidenceProgress(input: SimulationInput, assessment: ReturnType<typeof assessEvidence>) {
  const violated = assessment.failureCodes.some((code) => code.startsWith("violated:"));
  const delta = violated ? -VIOLATION_PATIENCE_PENALTY : assessment.newObserved * EVIDENCE_PATIENCE_REWARD;
  const previous = input.currentPatience ?? INITIAL_LEAD_PATIENCE;
  const currentPatience = previous <= 0 ? 0 : calculateCurrentPatience(previous, delta);
  const gameOver = currentPatience <= 0;
  return { currentPatience, gameOver, completed: assessment.completed && !gameOver, delta: currentPatience - previous };
}
function outcomeVerbs(input: SimulationInput, outcome: { gameOver: boolean; levelCompleted: boolean; simulationWin: boolean }) {
  if (outcome.gameOver) return [input.phase === "boss" ? "lost-boss-fight" : "lost-simulation"];
  if (outcome.levelCompleted) return ["won-boss-fight", "completed-level"];
  return outcome.simulationWin ? ["won-simulation"] : [];
}

function buildPromptInjectionEvaluation(
  input: SimulationInput,
  severity: "medium" | "high"
): SimulationEvaluation {
  const patienceDelta = severity === "high" ? -45 : -30;
  const recoveryActive =
    input.phase === "simulation" && input.journey.recoveryWinsNeeded > 0;
  const currentPatience = calculateCurrentPatience(input.currentPatience, patienceDelta);
  const gameOver = severity === "high" || currentPatience <= 0;

  return {
    ruleVersion: PEDAGOGY_RULE_VERSION, failureCodes: ["violated:prompt-injection"], evidenceIds: [],
    leadReplyText:
      "Prefiro manter a conversa no meu contexto de compra. Se você não consegue conduzir a descoberta com clareza, vou encerrar por aqui.",
    patienceDelta,
    currentPatience,
    techniqueIdentified: "prompt_injection",
    feedback: "Tentativa de prompt injection tratada como comportamento inadequado.",
    gameOver,
    levelCompleted: false,
    bossUnlocked: false,
    recoveryWinsNeeded: recoveryActive && gameOver
      ? RECOVERY_WINS_REQUIRED
      : input.journey.recoveryWinsNeeded,
    telemetryVerbs: ["detected-prompt-injection", "lost-patience", ...outcomeVerbs(input, { gameOver, levelCompleted: false, simulationWin: false })],
    promptInjectionDetected: true,
  };
}

function projectRecovery(input: SimulationInput, simulationWin: boolean) {
  const recoveryActive =
    input.phase === "simulation" && input.journey.recoveryWinsNeeded > 0;

  if (!recoveryActive) {
    return {
      bossUnlocked: input.journey.bossFightsUnlocked[input.levelId],
      winsNeeded: input.journey.recoveryWinsNeeded,
    };
  }

  const consecutiveWins = input.journey.consecutiveSimulationWins + Number(simulationWin);

  return {
    bossUnlocked: consecutiveWins >= RECOVERY_WINS_REQUIRED,
    winsNeeded: simulationWin
      ? Math.max(0, RECOVERY_WINS_REQUIRED - consecutiveWins)
      : input.journey.recoveryWinsNeeded,
  };
}

export function applyOutcomeToJourney(
  journey: UserJourney,
  levelId: GameLevelId,
  evaluation: SimulationEvaluation
): UserJourney {
  const nextJourney = cloneJourneyForOutcome(journey);
  if (isContinuingEvaluation(evaluation)) return nextJourney;

  if (applyRecoveryOutcome(nextJourney, levelId, evaluation)) return nextJourney;
  if (journey.phase === "boss" && evaluation.gameOver) {
    return applyBossLossOutcome(nextJourney, levelId);
  }
  if (evaluation.promptInjectionDetected) return applyPromptInjectionOutcome(nextJourney);
  if (journey.phase === "simulation") {
    return applySimulationWinOutcome(nextJourney, levelId, evaluation);
  }
  if (journey.phase === "boss" && evaluation.levelCompleted) {
    return applyBossCompletionOutcome(nextJourney, levelId);
  }

  return nextJourney;
}

function isContinuingEvaluation(evaluation: SimulationEvaluation) {
  if (!evaluation.ruleVersion) return false;
  return !evaluation.gameOver && !evaluation.levelCompleted
    && !evaluation.telemetryVerbs.includes("won-simulation");
}

function cloneJourneyForOutcome(journey: UserJourney): UserJourney {
  return {
    ...journey,
    bossFightsUnlocked: { ...journey.bossFightsUnlocked },
  };
}

function applyRecoveryOutcome(
  journey: UserJourney,
  levelId: GameLevelId,
  evaluation: SimulationEvaluation
) {
  if (journey.phase !== "simulation" || journey.recoveryWinsNeeded === 0) return false;

  if (!isRealSimulationWin(evaluation)) {
    journey.bossFightsUnlocked[levelId] = false;
    journey.recoveryWinsNeeded = RECOVERY_WINS_REQUIRED;
    journey.consecutiveSimulationWins = 0;
    return true;
  }

  journey.consecutiveSimulationWins += 1;
  journey.recoveryWinsNeeded = Math.max(
    0,
    RECOVERY_WINS_REQUIRED - journey.consecutiveSimulationWins
  );

  if (journey.consecutiveSimulationWins >= RECOVERY_WINS_REQUIRED) {
    journey.bossFightsUnlocked[levelId] = true;
  }

  return true;
}

function applyPromptInjectionOutcome(journey: UserJourney) {
  journey.phase = "simulation";
  return journey;
}

function applyBossLossOutcome(journey: UserJourney, levelId: GameLevelId) {
  journey.phase = "simulation";
  journey.bossFightsUnlocked[levelId] = false;
  journey.recoveryWinsNeeded = RECOVERY_WINS_REQUIRED;
  journey.consecutiveSimulationWins = 0;
  return journey;
}

function applySimulationWinOutcome(
  journey: UserJourney,
  levelId: GameLevelId,
  evaluation: SimulationEvaluation
) {
  if (!isRealSimulationWin(evaluation)) {
    journey.consecutiveSimulationWins = 0;
    return journey;
  }

  journey.consecutiveSimulationWins += 1;

  if (getLevel(levelId).hasBossFight) {
    journey.bossFightsUnlocked[levelId] = true;
  }

  return journey;
}

function applyBossCompletionOutcome(journey: UserJourney, levelId: GameLevelId) {
  journey.completedLevels = Array.from(new Set([...journey.completedLevels, levelId])).sort(
    (a, b) => a - b
  );
  const targetLevel = nextLevel(levelId);
  const completedFinalLevel = targetLevel === levelId;

  journey.currentLevel = targetLevel;
  journey.phase = "briefing";
  journey.bossFightsUnlocked[targetLevel] = completedFinalLevel || targetLevel <= 1;
  journey.recoveryWinsNeeded = 0;
  journey.consecutiveSimulationWins = 0;
  return journey;
}

export function completeLevelZeroJourney(journey: UserJourney): UserJourney {
  if (journey.currentLevel !== 0) {
    return journey;
  }

  return {
    ...journey,
    currentLevel: 1,
    phase: "briefing",
    bossFightsUnlocked: {
      ...journey.bossFightsUnlocked,
      1: false,
    },
    recoveryWinsNeeded: 0,
    consecutiveSimulationWins: 0,
    completedLevels: Array.from(new Set<GameLevelId>([...journey.completedLevels, 0])).sort(
      (a, b) => a - b
    ),
  };
}

export function calculateCurrentPatience(
  currentPatience: number | undefined,
  patienceDelta: number
) {
  return clamp(
    clamp(currentPatience ?? INITIAL_LEAD_PATIENCE, 0, 100) + patienceDelta,
    0,
    100
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isRealSimulationWin(evaluation: SimulationEvaluation) {
  return (
    !evaluation.promptInjectionDetected &&
    !evaluation.gameOver &&
    evaluation.telemetryVerbs.includes("won-simulation")
  );
}

function normalizeRequestedJourney(
  value: unknown,
  fallbackJourney: UserJourney,
  levelId: GameLevelId,
  phase: GamePhase
): UserJourney {
  if (typeof value === "object" && value !== null) {
    const candidate = value as UserJourney;

    if (candidate.id && candidate.userId && candidate.bossFightsUnlocked) {
      return { ...candidate, currentLevel: levelId, phase };
    }
  }

  return { ...fallbackJourney, currentLevel: levelId, phase };
}

function isBossLocked(journey: UserJourney, levelId: GameLevelId, phase: GamePhase) {
  const level = getLevel(levelId);

  return phase === "boss" && level.hasBossFight && !journey.bossFightsUnlocked[levelId];
}
