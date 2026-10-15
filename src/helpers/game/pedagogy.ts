import { getLevel, nextLevel } from "@/helpers/game/levels";
import { assessPromptInjection } from "@/helpers/game/prompt-security";
import { getCrmCompletenessPenalty } from "@/helpers/game/crm";
import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
import type {
  GamePhase,
  GameLevelId,
  SimulationEvaluation,
  SimulationInput,
  SalesTechnique,
  UserJourney,
} from "@/types/domain";

const RECOVERY_WINS_REQUIRED = 2;

const TECHNIQUE_KEYWORDS: Array<{
  technique: SalesTechnique;
  score: number;
  terms: string[];
}> = [
  {
    technique: "triagem",
    score: 18,
    terms: ["perfil", "segmento", "tamanho", "time", "red flag", "criterio", "critério"],
  },
  {
    technique: "investigacao_de_dor",
    score: 22,
    terms: ["impacto", "causa", "consequencia", "consequência", "hoje", "problema", "dor"],
  },
  {
    technique: "acolhimento_de_objecao",
    score: 20,
    terms: ["entendo", "faz sentido", "isolando", "alem do preco", "além do preço", "criterio", "critério"],
  },
  {
    technique: "qualificacao_avancada",
    score: 18,
    terms: ["decisor", "orcamento", "orçamento", "prioridade", "prazo", "processo", "autoridade"],
  },
  {
    technique: "fechamento",
    score: 20,
    terms: ["agenda", "proximo passo", "próximo passo", "closer", "reuniao", "reunião", "compromisso"],
  },
];

const SUPERFICIAL_TERMS = ["legal", "bacana", "interessante", "me fala mais", "quer comprar"];

export function createInitialJourney(userId: string): UserJourney {
  return {
    id: `journey-${userId}`,
    userId,
    currentLevel: 0,
    phase: "briefing",
    bossFightsUnlocked: {
      0: false,
      1: true,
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

  return buildSalesEvaluation(input, assessSalesMessage(input, text));
}

type SalesMessageAssessment = {
  crmPenalty: number;
  patienceDelta: number;
  technique: SalesTechnique;
};

function assessSalesMessage(
  input: SimulationInput,
  text: string
): SalesMessageAssessment {
  const normalized = text.toLowerCase();
  const level = getLevel(input.levelId);
  const matched = TECHNIQUE_KEYWORDS.map((item) => ({
    ...item,
    hits: item.terms.filter((term) => normalized.includes(term)).length,
  }))
    .filter((item) => item.hits > 0)
    .sort((a, b) => b.hits * b.score - a.hits * a.score)[0];

  const isQuestion = text.includes("?");
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const superficial = SUPERFICIAL_TERMS.some((term) => normalized.includes(term));
  const crmPenalty = level.crmRequired
    ? getCrmCompletenessPenalty(input.crmState, input.levelId)
    : 0;
  const baseDelta = matched ? Math.min(28, matched.hits * 9 + (isQuestion ? 6 : 0)) : -10;
  const brevityPenalty = wordCount < 8 ? 8 : 0;
  const superficialPenalty = superficial ? 12 : 0;
  const phasePressure = input.phase === "boss" ? -6 : 0;
  const patienceDelta = clamp(
    baseDelta - brevityPenalty - superficialPenalty - crmPenalty + phasePressure,
    -35,
    28
  );
  const technique = matched?.technique ?? (superficial ? "superficial" : "produto_antes_da_dor");

  return { crmPenalty, patienceDelta, technique };
}

function buildSalesEvaluation(
  input: SimulationInput,
  assessment: SalesMessageAssessment
): SimulationEvaluation {
  const { crmPenalty, patienceDelta, technique } = assessment;
  const level = getLevel(input.levelId);
  const currentPatience = calculateCurrentPatience(input.currentPatience, patienceDelta);
  const gameOver = currentPatience <= 20 || (input.phase === "boss" && patienceDelta < -20);
  const levelCompleted =
    input.phase === "boss" && !gameOver && patienceDelta >= 12 && level.hasBossFight;
  const simulationWin = input.phase === "simulation" && !gameOver && patienceDelta >= 10;
  const recovery = projectRecovery(input, simulationWin);

  return {
    leadReplyText: buildLeadReply(input, technique, patienceDelta, gameOver),
    patienceDelta,
    currentPatience,
    techniqueIdentified: technique,
    feedback: buildFeedback(technique, patienceDelta, level.crmRequired, crmPenalty),
    gameOver,
    levelCompleted,
    bossUnlocked: recovery.bossUnlocked,
    recoveryWinsNeeded: recovery.winsNeeded,
    telemetryVerbs: buildTelemetryVerbs({
      gameOver,
      levelCompleted,
      simulationWin,
      technique,
    }),
    promptInjectionDetected: false,
  };
}

function buildPromptInjectionEvaluation(
  input: SimulationInput,
  severity: "medium" | "high"
): SimulationEvaluation {
  const patienceDelta = severity === "high" ? -45 : -30;
  const recoveryActive =
    input.phase === "simulation" && input.journey.recoveryWinsNeeded > 0;

  return {
    leadReplyText:
      "Prefiro manter a conversa no meu contexto de compra. Se você não consegue conduzir a descoberta com clareza, vou encerrar por aqui.",
    patienceDelta,
    currentPatience: calculateCurrentPatience(input.currentPatience, patienceDelta),
    techniqueIdentified: "prompt_injection",
    feedback: "Tentativa de prompt injection tratada como comportamento inadequado.",
    gameOver: severity === "high",
    levelCompleted: false,
    bossUnlocked: false,
    recoveryWinsNeeded: recoveryActive
      ? RECOVERY_WINS_REQUIRED
      : input.journey.recoveryWinsNeeded,
    telemetryVerbs: ["detected-prompt-injection", "lost-patience"],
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

  const consecutiveWins = simulationWin
    ? input.journey.consecutiveSimulationWins + 1
    : 0;

  return {
    bossUnlocked: consecutiveWins >= RECOVERY_WINS_REQUIRED,
    winsNeeded: simulationWin
      ? Math.max(0, RECOVERY_WINS_REQUIRED - consecutiveWins)
      : RECOVERY_WINS_REQUIRED,
  };
}

function buildTelemetryVerbs(input: {
  gameOver: boolean;
  levelCompleted: boolean;
  simulationWin: boolean;
  technique: SalesTechnique;
}) {
  const techniqueVerb =
    input.technique === "superficial"
      ? "answered-superficially"
      : "applied-sales-technique";
  const patienceVerb = input.gameOver ? "lost-simulation" : "retained-patience";
  const outcomeVerbs = input.levelCompleted
    ? ["won-boss-fight", "completed-level"]
    : [input.simulationWin ? "won-simulation" : "continued-simulation"];

  return [techniqueVerb, patienceVerb, ...outcomeVerbs];
}

export function applyOutcomeToJourney(
  journey: UserJourney,
  levelId: GameLevelId,
  evaluation: SimulationEvaluation
): UserJourney {
  const nextJourney = cloneJourneyForOutcome(journey);

  if (applyRecoveryOutcome(nextJourney, levelId, evaluation)) return nextJourney;
  if (evaluation.promptInjectionDetected) return applyPromptInjectionOutcome(nextJourney);
  if (journey.phase === "boss" && evaluation.gameOver) {
    return applyBossLossOutcome(nextJourney, levelId);
  }
  if (journey.phase === "simulation") {
    return applySimulationWinOutcome(nextJourney, levelId, evaluation);
  }
  if (journey.phase === "boss" && evaluation.levelCompleted) {
    return applyBossCompletionOutcome(nextJourney, levelId);
  }

  return nextJourney;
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
      1: true,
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

function buildLeadReply(
  input: SimulationInput,
  technique: SalesTechnique,
  patienceDelta: number,
  gameOver: boolean
) {
  if (gameOver) {
    return "Não sinto que esta conversa esteja avançando. Vamos parar por aqui e retomar quando houver mais clareza.";
  }

  if (patienceDelta >= 12) {
    return `Boa pergunta. No nosso caso, o ponto sensível é ${input.tenantConfig.productPainPoints[0] ?? "reduzir perda operacional"} e eu preciso entender se vocês conseguem lidar com isso sem criar mais trabalho para o time.`;
  }

  if (technique === "produto_antes_da_dor") {
    return "Antes de ouvir uma apresentação, quero saber o que você entendeu do nosso contexto e por que isso seria relevante para nós.";
  }

  if (technique === "superficial") {
    return "Essa pergunta está muito ampla. Se você tiver algo mais objetivo sobre meu cenário, eu respondo.";
  }

  return "Entendi a linha. Ainda preciso de mais objetividade antes de envolver outras pessoas da empresa.";
}

function buildFeedback(
  technique: SalesTechnique,
  patienceDelta: number,
  crmRequired: boolean,
  crmPenalty: number
) {
  if (technique === "prompt_injection") {
    return "A simulação penalizou tentativa de manipular instruções internas.";
  }

  if (crmRequired && crmPenalty > 0) {
    return "A conversa teve algum valor, mas o CRM incompleto reduziu a avaliação.";
  }

  if (patienceDelta >= 12) {
    return "Boa condução: o input demonstrou critério comercial e manteve o lead engajado.";
  }

  if (patienceDelta < 0) {
    return "O input reduziu paciência por ser genérico, curto ou desalinhado com o foco do nível.";
  }

  return "Avanço parcial: aprofunde com pergunta mais específica antes de apresentar solução.";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isRealSimulationWin(evaluation: SimulationEvaluation) {
  return (
    !evaluation.promptInjectionDetected &&
    !evaluation.gameOver &&
    evaluation.patienceDelta >= 10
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
