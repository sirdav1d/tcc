import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import type { CrmState, GameLevelId, GamePhase, SimulationEvaluation, SimulationInput, UserJourney } from "@/types/domain";
import type { ArenaPhase } from "@/types/simulation";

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

export function buildLevelCase(levelId: GameLevelId, phase: ArenaPhase): SimulationInput {
  const user = demoUsers[1];
  return {
    tenant: demoTenant,
    tenantConfig: demoTenantConfig,
    user,
    journey: { ...createInitialJourney(user.id), currentLevel: levelId, phase },
    levelId,
    phase,
    sessionId: `case-${levelId}-${phase}`,
    sourceTurnId: "turn-1",
    scenario: createPedagogyScenario({ seed: "case-1", levelId, phase, mismatch: phase === "boss", tenantConfig: demoTenantConfig, contact: { name: "Marcos Ito", role: "Head de vendas" } }),
    previousEvidence: [],
    message: "",
    crmState: {},
  };
}
