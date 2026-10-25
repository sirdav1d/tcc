import { createInitialJourney } from "@/helpers/game/pedagogy";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import type { CrmState, GameLevelId, GamePhase, SimulationEvaluation, UserJourney } from "@/types/domain";

const defaultCrmState: CrmState = {
  company: "",
  contactName: "",
  authority: "",
  pain: "",
  budget: "",
  timing: "",
  nextStep: "",
  scheduledAt: "",
  notes: "",
};

export function buildJourney(
  overrides: Partial<UserJourney> = {},
  userId = "user-sdr-demo"
): UserJourney {
  const initial = createInitialJourney(userId);

  return {
    ...initial,
    ...overrides,
    bossFightsUnlocked: {
      ...initial.bossFightsUnlocked,
      ...overrides.bossFightsUnlocked,
    },
  };
}

export function buildCrmState(overrides: Partial<CrmState> = {}): CrmState {
  return { ...defaultCrmState, ...overrides };
}

export function buildSimulationEvaluation(
  overrides: Partial<SimulationEvaluation> = {}
): SimulationEvaluation {
  return {
    leadReplyText: "Conteúdo do lead.",
    feedback: "Boa condução.",
    techniqueIdentified: "investigacao_de_dor",
    gameOver: false,
    levelCompleted: false,
    bossUnlocked: false,
    recoveryWinsNeeded: 0,
    telemetryVerbs: ["applied-sales-technique", "won-simulation"],
    promptInjectionDetected: false,
    modelUsed: "deterministic-fallback",
    ...overrides,
  };
}

export function buildPersonaContext(seed: string, levelId: GameLevelId = 1, phase: GamePhase = "simulation") {
  return buildSimulationPersonaContext({ seed, levelId, phase, lead: buildLeadIdentity({ seed, levelId }) });
}
