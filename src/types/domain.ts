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

export type IcpSegment = "B2B" | "B2C";

export type IcpCriteria = {
  segments: IcpSegment[];
  size: { label: string; minimum: number } | null;
  redFlags: string[];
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
  icpCriteria: IcpCriteria | null;
  // What the company offers to whoever buys, in the manager's words. Level 3 plays with them from three up.
  offerConditions: string[];
  updatedAt: string;
};

export type AppUser = {
  id: string;
  tenantId: string;
  role: UserRole;
  email: string;
  fullName: string;
  avatarId?: string | null;
};

export type BossFightDefinition = {
  title: string;
  bias: string;
  failureTrap: string;
  successSignal: string;
};

export type LevelBriefing = {
  expectedBehavior: string;
  steps: Array<{ title: string; description: string }>;
  concepts: Array<{ term: string; definition: string }>;
};

// One item of company context, as the seller reads it in the briefing.
export type LevelCriterionRow = { id: string; label: string; value: string | string[] };

// The manager's ICP as level one shows it: what the lead must match and what blocks the sale.
export type LevelOneFit = { accepted: string[]; blockers: string[] };

export type CompanyContextSummary = Pick<TenantConfig, "productPainPoints" | "commonObjections" | "averageTicket" | "decisionCriteria"> & {
  market: string;
  icpCriteria: IcpCriteria | null;
  canConfigure: boolean;
};

export type LevelDefinition = {
  id: GameLevelId;
  title: string;
  focus: string;
  purpose: string;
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

export type SimulationHistoryMessage = { role: "user" | "assistant"; content: string };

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
  crmState?: Partial<CrmState>;
  intents?: import("./pedagogy").LevelOneIntents;
  disclosedFactIds?: string[];
  // Level two: the case stays on the scenario; the progress and the kind of turn come from the attempt.
  diagnosis?: import("./pedagogy").DiagnosisProgress;
  // Level three: the case stays on the scenario; the progress lives in the attempt's pedagogy state.
  negotiation?: import("./pedagogy").NegotiationProgress;
  turnKind?: import("./simulation").TurnKind;
};

export type SimulationEvaluation = {
  ruleVersion?: string;
  failureCodes?: string[];
  evidenceIds?: string[];
  leadReplyText: string;
  techniqueIdentified: SalesTechnique;
  feedback: string;
  gameOver: boolean;
  levelCompleted: boolean;
  bossUnlocked: boolean;
  recoveryWinsNeeded: number;
  telemetryVerbs: string[];
  promptInjectionDetected: boolean;
  terminationReason?: "prompt_injection";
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
  intents?: import("./pedagogy").LevelOneIntents;
  disclosedFactIds?: string[];
  disclosures?: Array<{ factId: string; quote: string }>;
  levelOne?: { vagueFactId: string | null; decisionNotice?: import("./pedagogy").LevelOneDecisionNotice | null;
    // The decision the seller wrote in the chat before the buttons appeared.
    earlyDecision?: import("./pedagogy").LevelOneDecision };
  // `ideas`: questions the seller could ask next, written from the lead's last answer.
  levelTwo?: { vagueFactId: string | null; ideas?: string[] };
  // Level two: the lead's closing line, shown as a message after the reply.
  closingText?: string;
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
  averageMessagesToComplete: number | null;
  averageActiveMsToComplete: number | null;
  bossWinRate: number | null;
  aiTokensUsed: number;
  averageCostPerSession: number | null;
  ttfbP95Ms: number | null;
  gaps: Array<{ label: string; value: number; code?: string; numerator?: number; denominator?: number }>;
  progressByLevel: Array<{ level: string; completed: number; inProgress: number }>;
  coverage?: { legacySessions: number; v2Sessions: number; assessedV2Sessions: number };
  denominators?: { bossAttempts: number; usageAttempts: number; unknownCostAttempts: number };
  range?: { fromDate: string; toDateInclusive: string };
  progressBasis?: "current-journey-at-snapshot";
};
