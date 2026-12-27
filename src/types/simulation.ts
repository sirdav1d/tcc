import type { LeadPersona, CrmState, DiSCProfile, GameLevelId, GamePhase, SimulationEvaluation, UserJourney } from "./domain";
export type ArenaPhase = Extract<GamePhase, "simulation" | "boss">;
export type AttemptChecklistItem = { id: string; label: string; state: "pending" | "answered" | "verified-ok" | "verified-blocking"; answer?: string | null };
// What the browser may know about a Level 2 attempt: nothing of the case until it ends.
export type AttemptDiagnosis = {
  moment: import("./pedagogy").ConversationMoment; questions: number;
  stages: Array<{ id: import("./pedagogy").DiagnosisStage; done: boolean }>;
  hints: Array<{ topic: string; question: string }>;
  submissionsLeft: number; notice: string | null; draft: string | null;
  result: null | {
    need: string; reason: string; diagnosis: string;
    supports: import("./pedagogy").DiagnosisSupport[]; missed: string[]; comment: string;
  };
};
// What the browser may know about a Level 3 attempt: the offer and the conditions, never which one answers until it ends.
export type AttemptNegotiation = {
  offer: import("./pedagogy").NegotiationOffer; conditions: import("./pedagogy").OfferCondition[]; fictional: boolean;
  stages: Array<{ id: "acknowledge" | "reason" | "answer"; done: boolean }>;
  hint: string | null;
  notice: string | null;
  result: null | {
    objection: string; literal: boolean; reason: string; answer: string;
    quotes: { acknowledge: string | null; reason: string | null; answer: string | null };
    mistakes: Array<{ kind: import("./pedagogy").NegotiationMistake["kind"]; quote: string }>;
  };
};
// What the browser may know about a sale of levels 4 and 5: where it is, and the offer once it can be sent.
export type AttemptSale = {
  moment: import("./pedagogy").SaleMoment; gate: import("./pedagogy").SaleGate | null; offer: import("./pedagogy").NegotiationOffer | null;
  // Level 5 only: the times to choose from, without saying which ones fit, and the handoff once it has begun.
  slots?: Array<Pick<import("./pedagogy").MeetingSlot, "id" | "label">> | null;
  handoff?: AttemptHandoff | null;
};
// `result` stays null while the attempt runs. `meeting` is the label of the time agreed.
export type AttemptHandoff = {
  reportsLeft: number; notice: string | null;
  result: null | { crm: import("./pedagogy").CrmFieldReview[]; report: string | null; wrongTimes: number; meeting: string | null };
};
export type AttemptView = {
  id: string; levelId: GameLevelId; phase: ArenaPhase;
  status: "active" | "completed" | "game_over" | "abandoned";
  stateVersion: number; crmVersion: number; crm: CrmState;
  messages: Array<{ id: string; role: "user" | "assistant"; content: string }>;
  serverNow: string; activeElapsedMs: number; clockPaused: boolean;
  bossTimeLimitMs: number; terminationReason: "time_expired" | "prompt_injection" | null;
  // `disc` (and `role` in Level 1) stays null while the attempt is active; the server reveals it only at the end.
  lead: { name: string; role: string | null; disc: DiSCProfile | null } | null;
  observedCriteria: string[];
  checklist: AttemptChecklistItem[];
  decisionNotices?: { incomplete: number; mismatch: number } | null;
  diagnosis?: AttemptDiagnosis | null;
  diagnosisNotices?: { earlyOffer: number; earlySummary: number; incompleteSummary: number; wrongSummary: number; confrontation?: number } | null;
  negotiation?: AttemptNegotiation | null;
  sale?: AttemptSale | null;
};
export type LevelOneSeller = { name: string; company: string };
export type SimulationClockSyncResult = {
  attempt: AttemptView;
  journey: UserJourney;
};
export type StartAttemptRequest = { requestId: string; expectedJourneyVersion: number; phase: ArenaPhase };
export type RestartAttemptRequest = StartAttemptRequest & { sessionId: string; expectedStateVersion: number };
export type TurnKind = "message" | "diagnosis" | "offer" | "schedule" | import("./pedagogy").LevelOneDecision;
export type TurnRequest = { sessionId: string; requestId: string; expectedStateVersion: number; message: string; kind?: TurnKind };
export type CrmPatchRequest = { sessionId: string; requestId: string; expectedCrmVersion: number; patch: Partial<CrmState> };
export type TurnResult = { requestId: string; attempt: AttemptView; journey: UserJourney; evaluation: SimulationEvaluation };
export type SimulationPersonaContext = {
  attemptSeed: string;
  persona: LeadPersona;
  behaviorDirectives: string[];
  bossContext?: {
    title: string;
    bias: string;
    failureTrap: string;
    successSignal: string;
    antiMemorizationVariable?: string;
  };
};

// Internal server-only reservation contracts; never spread these into SSE.
export type SimulationPedagogyState = {
  scenario?: import("./pedagogy").PedagogyScenario;
  ruleVersion: string; revealedFactIds: string[];
  evidence: import("./pedagogy").AssessmentEvidence[];
  // Level two conversation and diagnosis progress; the case itself stays in `scenario`.
  diagnosis?: import("./pedagogy").DiagnosisProgress;
  negotiation?: import("./pedagogy").NegotiationProgress;
  sale?: import("./pedagogy").SaleProgress;
  handoff?: import("./pedagogy").HandoffProgress;
};
type SimulationScenarioSnapshot = {
  schemaVersion: number; catalogVersion: number; seed: string; levelId: GameLevelId; phase: ArenaPhase;
  // Attempts from before the conditions existed have no such key.
  tenantConfig: Omit<import("./domain").TenantConfig, "tenantId" | "salesFramework" | "updatedAt" | "offerConditions"> & { version: string; offerConditions?: string[] };
  persona: SimulationPersonaContext | null; facts: Record<string, unknown>; criteria: unknown[]; revealRules: unknown[];
};
export type SimulationOpeningPreparation = { kind: "pending"; attempt: AttemptView; context: { scenarioSnapshot: SimulationScenarioSnapshot } } | { kind: "opened"; attempt: AttemptView };
export type SimulationOpeningCommit = { sessionId: string; persona: SimulationPersonaContext; scenario: import("./pedagogy").PedagogyScenario; opening: { text: string; model: string } };
export type ReservedSimulationTurn = {
  kind: "reserved"; turnId: string; attemptId: string; model: string; ordinal: number;
  attempt: AttemptView; journey: UserJourney; crmSnapshot: Partial<CrmState>; crmVersion: number;
  context: { scenarioSnapshot: SimulationScenarioSnapshot; pedagogyState: SimulationPedagogyState };
};
export type SimulationTurnReservation = ReservedSimulationTurn | { kind: "replay"; result: TurnResult };
export type SimulationTerminalOutcome = "active" | "won" | "lost";
export type SimulationTurnCommit = { terminalOutcome: SimulationTerminalOutcome; turnId: string; expectedJourneyVersion: number; expectedStateVersion: number;
  evaluation: SimulationEvaluation; journey: UserJourney; pedagogyState: SimulationPedagogyState; telemetry: unknown[] };
export type AiTurnAdmission = { turnId: string; attemptId: string; model: string };
