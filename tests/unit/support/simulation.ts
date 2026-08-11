import { createInitialJourney } from "@/helpers/game/pedagogy";
import type { CrmState, SimulationEvaluation, UserJourney } from "@/types/domain";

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
    patienceDelta: 15,
    currentPatience: 85,
    techniqueIdentified: "investigacao_de_dor",
    gameOver: false,
    levelCompleted: false,
    bossUnlocked: false,
    recoveryWinsNeeded: 0,
    telemetryVerbs: ["applied-sales-technique", "retained-patience", "won-simulation"],
    promptInjectionDetected: false,
    modelUsed: "deterministic-fallback",
    ...overrides,
  };
}
