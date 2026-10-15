export type UserRole = "admin" | "sdr";

export type GameLevelId = 0 | 1 | 2 | 3 | 4 | 5;

export type GamePhase = "briefing" | "warmup" | "simulation" | "boss";

export type DiSCProfile = "D" | "I" | "S" | "C";

export type SalesTechnique =
  | "triagem"
  | "investigacao_de_dor"
  | "acolhimento_de_objecao"
  | "qualificacao_avancada"
  | "fechamento"
  | "prompt_injection"
  | "superficial"
  | "produto_antes_da_dor";

export type Tenant = {
  id: string;
  name: string;
};

export type TenantConfig = {
  id: string;
  tenantId: string;
  salesFramework: string;
  idealCustomerProfile: string;
  productPainPoints: string[];
  commonObjections: string[];
  averageTicket: number;
  market: string;
  decisionCriteria: string[];
  updatedAt: string;
};

export type AppUser = {
  id: string;
  tenantId: string;
  role: UserRole;
  email: string;
  fullName: string;
};

export type BossFightDefinition = {
  title: string;
  bias: string;
  failureTrap: string;
  successSignal: string;
};

export type LevelBriefing = {
  scenario: string;
  example: {
    seller: string;
    lead: string;
  };
  expectedBehavior: string;
};

export type LevelDefinition = {
  id: GameLevelId;
  title: string;
  focus: string;
  objective: string;
  briefing: LevelBriefing | null;
  warmup: string[];
  evaluatedSkills: SalesTechnique[];
  crmRequired: boolean;
  hasBossFight: boolean;
  boss?: BossFightDefinition;
};

export type UserJourney = {
  version: number;
  id: string;
  userId: string;
  currentLevel: GameLevelId;
  phase: GamePhase;
  bossFightsUnlocked: Record<GameLevelId, boolean>;
  recoveryWinsNeeded: number;
  consecutiveSimulationWins: number;
  completedLevels: GameLevelId[];
  warmupCompletedLevels?: GameLevelId[];
};

export type LeadPersona = {
  name: string;
  role: string;
  disc: DiSCProfile;
  mood: "curioso" | "evasivo" | "hostil" | "analitico" | "apressado";
  hiddenConstraint?: string;
};

export type CrmState = {
  company: string;
  contactName: string;
  authority: string;
  pain: string;
  budget: string;
  timing: string;
  nextStep: string;
  scheduledAt: string;
  notes: string;
};

export type SimulationPersonaContext = {
  attemptSeed: string;
  persona: LeadPersona;
  behaviorDirectives: string[];
  bossContext?: {
    title: string;
    bias: string;
    failureTrap: string;
    successSignal: string;
    antiMemorizationVariable: string;
  };
};

export type SimulationHistoryMessage = { role: "user" | "assistant"; content: string };

export type StoredSimulationSession = {
  id: string;
  levelId: GameLevelId;
  phase: GamePhase;
  status: string;
  currentPatience: number;
  stateVersion: number;
  messageHistory: SimulationHistoryMessage[];
  crmState: Partial<CrmState>;
  personaContext?: SimulationPersonaContext;
};

export type SimulationInput = {
  scenario?: import("./pedagogy").PedagogyScenario;
  previousEvidence?: import("./pedagogy").AssessmentEvidence[];
  confirmedHistory?: Array<{ role: "user" | "assistant"; content: string }>;
  revealedSummary?: string;
  sourceTurnId?: string;
  tenant: Tenant;
  tenantConfig: TenantConfig;
  user: AppUser;
  journey: UserJourney;
  levelId: GameLevelId;
  phase: GamePhase;
  sessionId: string;
  message: string;
  history?: SimulationHistoryMessage[];
  currentPatience?: number;
  crmState?: Partial<CrmState>;
};

export type SimulationEvaluation = {
  ruleVersion?: string;
  failureCodes?: string[];
  evidenceIds?: string[];
  leadReplyText: string;
  patienceDelta: number;
  currentPatience: number;
  techniqueIdentified: SalesTechnique;
  feedback: string;
  gameOver: boolean;
  levelCompleted: boolean;
  bossUnlocked: boolean;
  recoveryWinsNeeded: number;
  telemetryVerbs: string[];
  promptInjectionDetected: boolean;
  ttfbMs?: number | null;
  modelLatencyMs?: number;
  modelUsed?: string;
  usageAccounted?: boolean;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
  aiFallbackReason?: "live-ai-provider-or-schema-error";
  aiFailureModels?: string[];
};

export type TelemetryRecord = {
  id: string;
  tenantId: string;
  userId: string;
  sessionId: string;
  xapiStatement: unknown;
  createdAt: string;
};

export type AnalyticsSnapshot = {
  activeSdrs: number;
  averagePatienceRetention: number | null;
  bossWinRate: number | null;
  aiTokensUsed: number;
  averageCostPerSession: number | null;
  ttfbP95Ms: number | null;
  gaps: Array<{ label: string; value: number; code?: string; numerator?: number; denominator?: number }>;
  progressByLevel: Array<{ level: string; completed: number; inProgress: number }>;
  patienceTrend: Array<{ day: string; average: number | null; samples?: number }>;
  coverage?: { legacySessions: number; v2Sessions: number; assessedV2Sessions: number };
  denominators?: { patienceSamples: number; bossAttempts: number; usageAttempts: number; unknownCostAttempts: number };
  range?: { fromDate: string; toDateInclusive: string };
  progressBasis?: "current-journey-at-snapshot";
};
