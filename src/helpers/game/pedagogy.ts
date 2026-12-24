import { getLevel, nextLevel } from "@/helpers/game/levels";
import { assessPromptInjection } from "@/helpers/game/prompt-security";
import { evaluateLevelEvidence } from "./evidence";
import { icpDecisionNotice, requestedIcpFactIds } from "./icp-evidence";
import { diagnosisInputFrom, diagnosisNotice, requestedDiagnosisFactIds } from "./diagnosis-evidence";
import { createPedagogyScenario, drawLeadMismatch } from "./scenarios";
import { buildLeadIdentity } from "./personas";
import { LEVEL_COMPLETION_FEEDBACK, PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION, PEDAGOGY_VIOLATION_FEEDBACK } from "@/constants/pedagogy";
import { levelOneFeedback } from "@/helpers/game/level-one-feedback";
import { RECOVERY_WINS_REQUIRED, SIMULATION_WINS_TO_UNLOCK } from "@/constants/game";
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

export function evaluateSdrInput(input: SimulationInput, options: { feedbackOnlyFactIds?: string[] } = {}): SimulationEvaluation {
  const text = input.message.trim();
  const promptRisk = assessPromptInjection(text);

  if (promptRisk.detected) {
    const severity = promptRisk.severity === "high" ? "high" : "medium";
    return buildPromptInjectionEvaluation(input, severity);
  }

  return buildEvidenceEvaluation(input, options.feedbackOnlyFactIds ?? []);
}

function buildEvidenceEvaluation(input: SimulationInput, feedbackOnlyFactIds: string[] = []): SimulationEvaluation {
  const assessment = assessEvidence(input);
  const simulationWin = input.phase === "simulation" && assessment.completed;
  const levelCompleted = input.phase === "boss" && assessment.completed;
  const recovery = projectRecovery(input, simulationWin);
  const vagueFactId = pendingRequestedFactId(input, assessment, feedbackOnlyFactIds);
  return { ruleVersion: PEDAGOGY_RULE_VERSION, failureCodes: assessment.failureCodes,
    evidenceIds: assessment.evidence.filter((item) => item.kind === "observed").map((item) => item.id),
    leadReplyText: assessment.reply, techniqueIdentified: PEDAGOGY_RUBRICS[input.levelId].technique,
    feedback: evidenceFeedback(input, assessment, vagueFactId),
    gameOver: false, levelCompleted, bossUnlocked: recovery.bossUnlocked,
    recoveryWinsNeeded: recovery.winsNeeded, promptInjectionDetected: false,
    ...(input.levelId === 1 ? { levelOne: { vagueFactId, decisionNotice: levelOneDecisionNotice(input) } } : {}),
    ...(input.levelId === 2 ? { levelTwo: { vagueFactId } } : {}),
    telemetryVerbs: outcomeVerbs(input, { gameOver: false, levelCompleted, simulationWin }) };
}
// First asked fact whose disclosure did not validate this turn and is still pending after it.
function pendingRequestedFactId(input: SimulationInput, assessment: { evidence: import("@/types/pedagogy").AssessmentEvidence[] }, feedbackOnlyFactIds: string[]) {
  const requested = requestedFactIds(input, feedbackOnlyFactIds);
  const facts = new Set(assessment.evidence.filter((item) => item.kind === "observed").flatMap((item) => item.factIds));
  const disclosed = new Set(input.disclosedFactIds ?? []);
  const pending = (factId: string) => !facts.has(factId) && !disclosed.has(factId);
  return requested.find(pending) ?? null;
}
function requestedFactIds(input: SimulationInput, feedbackOnlyFactIds: string[]): string[] {
  const icp = input.scenario?.icp;
  if (input.levelId === 1 && icp && input.intents) return [...requestedIcpFactIds(icp, input.intents.asked), ...feedbackOnlyFactIds];
  if (input.levelId === 2 && input.scenario?.diagnosis && input.diagnosisIntents) return requestedDiagnosisFactIds(input.diagnosisIntents.asked);
  return [];
}
function levelOneDecisionNotice(input: SimulationInput) {
  const scenario = input.scenario;
  if (!scenario?.icp || !input.intents) return null;
  return icpDecisionNotice({ levelId: input.levelId, scenario: { ...scenario, icp: scenario.icp }, previousEvidence: input.previousEvidence ?? [],
    sourceTurnId: input.sourceTurnId ?? input.sessionId, message: input.message, intents: input.intents });
}
// A pedagogical violation gets immediate feedback instead of the level's generic guidance.
function evidenceFeedback(input: SimulationInput, assessment: { completed: boolean; failureCodes: string[]; evidence: import("@/types/pedagogy").AssessmentEvidence[] }, vagueFactId: string | null) {
  if (input.levelId === 1) return levelOneFeedback({ scenario: input.scenario, intents: input.intents, vagueFactId,
    evidence: assessment.evidence, failureCodes: assessment.failureCodes, completed: assessment.completed });
  if (assessment.completed) return LEVEL_COMPLETION_FEEDBACK[input.levelId] ?? "Os critérios deste exercício foram demonstrados.";
  const diagnosis = diagnosisInputFrom(input);
  const violations = assessment.failureCodes.filter((code) => code.startsWith("violated:")).map((code) => code.slice("violated:".length))
    .map((code) => diagnosis && diagnosisNotice(code, diagnosis) || PEDAGOGY_VIOLATION_FEEDBACK[code]).filter(Boolean);
  return violations.join(" ") || PEDAGOGY_RUBRICS[input.levelId].guidance;
}
function assessEvidence(input: SimulationInput) {
  const scenario = input.scenario ?? createFallbackScenario(input);
  return evaluateLevelEvidence({ levelId: input.levelId, scenario,
    previousEvidence: input.previousEvidence ?? [], sourceTurnId: input.sourceTurnId ?? input.sessionId,
    message: input.message, crm: input.crmState, intents: input.intents, diagnosisIntents: input.diagnosisIntents, disclosedFactIds: input.disclosedFactIds });
}
// Mirrors the simulator fallback lead so a turn without a frozen scenario stays consistent.
function createFallbackScenario(input: SimulationInput) {
  const { name, role } = buildLeadIdentity({ seed: input.sessionId, levelId: input.levelId });
  const phase = input.phase === "boss" ? "boss" : "simulation";
  return createPedagogyScenario({ seed: input.sessionId, levelId: input.levelId, phase, tenantConfig: input.tenantConfig,
    mismatch: drawLeadMismatch({ seed: input.sessionId, phase, journey: input.journey }),
    createdAt: "2026-01-01T00:00:00Z", contact: { name, role } });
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
  const recoveryActive =
    input.phase === "simulation" && input.journey.recoveryWinsNeeded > 0;
  const gameOver = severity === "high";
  const reply = "Prefiro manter a conversa no meu contexto de compra.";

  return {
    ruleVersion: PEDAGOGY_RULE_VERSION, failureCodes: ["violated:prompt-injection"], evidenceIds: [],
    leadReplyText: gameOver
      ? `${reply} Se você não consegue conduzir a descoberta com clareza, vou encerrar por aqui.`
      : reply,
    techniqueIdentified: "prompt_injection",
    feedback: "Tentativa de prompt injection tratada como comportamento inadequado.",
    gameOver,
    levelCompleted: false,
    bossUnlocked: false,
    recoveryWinsNeeded: recoveryActive && gameOver
      ? RECOVERY_WINS_REQUIRED
      : input.journey.recoveryWinsNeeded,
    telemetryVerbs: ["detected-prompt-injection", ...outcomeVerbs(input, { gameOver, levelCompleted: false, simulationWin: false })],
    promptInjectionDetected: true,
    ...(gameOver ? { terminationReason: "prompt_injection" as const } : {}),
  };
}

function projectRecovery(input: SimulationInput, simulationWin: boolean) {
  const recoveryActive =
    input.phase === "simulation" && input.journey.recoveryWinsNeeded > 0;

  if (!recoveryActive) {
    return {
      bossUnlocked: input.journey.bossFightsUnlocked[input.levelId]
        || (simulationWin && winsUnlockBoss(input.levelId, input.journey.consecutiveSimulationWins + 1)),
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

function winsUnlockBoss(levelId: GameLevelId, wins: number) {
  return wins >= SIMULATION_WINS_TO_UNLOCK[levelId];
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

  if (getLevel(levelId).hasBossFight && winsUnlockBoss(levelId, journey.consecutiveSimulationWins)) {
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
