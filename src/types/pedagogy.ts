import type { CrmState, GameLevelId, IcpCriteria, IcpSegment, SalesTechnique } from "./domain";
import type { ArenaPhase } from "./simulation";

export type AssessmentEvidence = {
  id: string; criterionId: string; sourceTurnId: string;
  kind: "observed" | "missing" | "violated"; ruleVersion: "pedagogy-v2";
  factIds: string[];
};
export type IcpCriterionRef = "segment" | "size" | `redFlag:${number}`;
// failing is the criterion the lead does not meet; size is null when the manager set no size.
export type IcpScenarioFacts = {
  criteria: IcpCriteria; segment: IcpSegment; size: number | null; failing: IcpCriterionRef | null;
};
// What the AI classified in the seller's message; the rules decide from these, never from phrases.
export type LevelOneIntents = {
  asked: IcpCriterionRef[]; decision: "none" | "advance" | "disqualify";
  reason: IcpCriterionRef | "none"; respectful: boolean;
};
// The button the seller presses once the level one conversation has ended.
export type LevelOneDecision = "qualify" | "disqualify";
// Recorded when the seller writes a decision before the buttons; attempts played before the buttons may hold "mismatch".
export type LevelOneDecisionNotice = "incomplete" | "mismatch";
export type LevelOneSupport = "guided" | "independent" | "assisted" | "ended";
// Level 2 facts the lead can hold back: the cause, the consequence and the loss figure.
export type DiagnosisFactRef = "cause" | "consequence" | "impact";
export type DiagnosisPeriod = "por dia" | "por semana" | "por mês";
// What a summary can get wrong or leave out; the period is told apart so the player knows the figure itself is right.
export type SummaryPart = DiagnosisFactRef | "period";
// Private to the server: the case never reaches the browser, and the loss figure stays out of classification prompts.
export type DiagnosisCase = { symptom: string; cause: string; consequence: string; impact: { value: number; unit: string; period: DiagnosisPeriod } };
export type SummaryMatch = "absent" | "matches" | "differs";
// What the AI read in the seller's message at Level 2; the rules decide from these, never from phrases.
export type LevelTwoIntents = {
  asked: DiagnosisFactRef[];
  summary: { present: boolean; cause: SummaryMatch; consequence: SummaryMatch; value: number; period: DiagnosisPeriod | "not-said" };
  offersSolution: boolean; respectful: boolean;
};
export type LevelOneDisclosure = {
  factId: string; state: "confirmed" | "denied" | "unclear"; quote: string;
};
// What the lead's own sentence says about who will use the purchase.
export type LevelOnePurchase = {
  quote: string; topic: "who-will-use" | "delivery" | "who-decides" | "other"; tone: "stated" | "question" | "hypothesis" | "doubt";
  use: "company-use" | "personal-use" | "company" | "not-said";
};
// Private exercise facts, never a claim about the tenant's actual customers.
export type PedagogyScenario = {
  id: string; ruleVersion: "pedagogy-v2"; catalogVersion: 2;
  levelId: GameLevelId; phase: ArenaPhase; context: { market: string; offering: string; need?: string };
  identity: { company: { id: string; name: string }; contact: { name: string; role: string } };
  publicFactIds: string[]; revealRules: Record<string, string[]>;
  segment: "B2B" | "B2C"; teamSize: number; icp?: IcpScenarioFacts; diagnosis?: DiagnosisCase; leadCase?: LeadCase; negotiation?: NegotiationCase;
  budget: "approved" | "pending"; risk: "none" | "legal";
  meetingAt: string; meetingWindowEnd: string;
};
export type PedagogyCrmClaim = {
  field: "company" | "contactName" | "authority";
  status: "confirmed" | "unknown" | "ambiguous" | "contradicted"; factIds: string[];
};
export type LevelEvidenceInput = {
  levelId: GameLevelId; scenario: PedagogyScenario;
  previousEvidence: AssessmentEvidence[]; sourceTurnId: string;
  message: string; crm?: Partial<CrmState>; intents?: LevelOneIntents; decision?: LevelOneDecision | null; diagnosisIntents?: LevelTwoIntents;
  disclosedFactIds?: string[];
};
export type LevelEvidenceResult = {
  evidence: AssessmentEvidence[]; failureCodes: string[]; revealedFactIds: string[];
  claims: PedagogyCrmClaim[];
  newObserved: number; completed: boolean; reply: string;
};
export type EvidenceRule = {
  id: string; requires: string[]; factIds: string[];
  patterns: RegExp[]; reply: string;
  check?: (input: LevelEvidenceInput) => boolean;
};
export type LevelRubric = { technique: SalesTechnique; criteria: string[]; guidance: string };

// Level 2 free conversation: the lead knows the clues; only the server knows the need, the reason and which clues matter.
export type DiagnosisStage = "today" | "obstacle" | "goal";
export type LeadClue = { id: string; stage: DiagnosisStage; fact: string; topic: string; question: string; decisive: boolean };
export type LeadCase = {
  complaint: string; request: string; requestFits: boolean; clues: LeadClue[];
  // The names and habits the lead answers with when the question is not about a clue. Attempts opened before it have none.
  routine?: string;
  need: string; reason: string; closing: { ready: string; closed: string };
};
export type ToldClue = { clueId: string; quote: string };
export type ConversationMoment = "conversation" | "ready" | "closed";
export type DiagnosisSupport = { diagnosisQuote: string; leadQuote: string };
export type DiagnosisJudgement = {
  conclusion: "matches" | "differs" | "absent"; conclusionQuote: string;
  supports: DiagnosisSupport[]; invented: string[]; comment: string;
};
export type DiagnosisReview = {
  approved: boolean; problem: "conclusion" | "invented" | "support" | null;
  supports: DiagnosisSupport[]; invented: string | null; missedStage: DiagnosisStage | null;
};
// Private to the server, kept in the attempt's pedagogy state.
export type DiagnosisSubmission = { text: string; review: DiagnosisReview; comment: string };
export type DiagnosisProgress = {
  toldClues: ToldClue[]; questions: number; moment: ConversationMoment;
  submissions: DiagnosisSubmission[]; notice: string | null;
};

// Level 3 negotiation. The lead's AI receives the sign and the reason only when the server releases them, and never which condition answers.
export type NegotiationFact = "sign" | "reason";
// What the seller sends first. Cases from before the terms existed, or a company that registered none of them, have no payment or delivery.
export type NegotiationOffer = { product: string; price: number; payment?: string; delivery?: string };
export type OfferCondition = { id: string; text: string };
export type NegotiationCase = {
  offer: NegotiationOffer; conditions: OfferCondition[]; fictional: boolean;
  objection: string; routine: string; sign: string; reason: string;
  // True when the objection is the reason itself, not the cover of another one.
  literal: boolean; answerId: string;
  // The ideas of each stage, one per line: the attempt view sends the text of the current stage.
  hints: { acknowledge: string; reason: string }; closing: { won: string; lost: string };
};
// What the judge read in the seller's message. Every quote is copied from it; an empty one means the item is absent.
export type NegotiationReading = {
  acknowledged: string; asked: "none" | "open" | "on-target"; askedQuote: string;
  offered: Array<{ conditionId: string; quote: string }>; discount: string; confrontation: string; promised: string;
};
export type NegotiationMistake = { kind: "early-discount" | "confrontation" | "promise"; quote: string };
export type NegotiationDecision = {
  acknowledged: string | null; release: NegotiationFact | null;
  // "list" is more than one condition at once: naming several is not choosing one.
  offer: "none" | "early" | "wrong" | "list" | "right"; offeredIds: string[];
  mistake: NegotiationMistake | null; outcome: "active" | "won" | "lost";
  // The excerpt of the condition that answers the objection, when the seller offered it with fitting numbers.
  answerQuote: string | null;
  // For the notices that help: the first condition offered and whether the seller asked about the concern.
  offerQuote: string | null; asked: boolean;
};
// Private to the server, kept in the attempt's pedagogy state. `at` is the seller's message number, from 1.
export type NegotiationProgress = {
  messages: number; acknowledged: { quote: string; at: number } | null;
  told: Partial<Record<NegotiationFact, { quote: string; at: number }>>;
  offeredIds: string[]; mistakes: Array<NegotiationMistake & { at: number }>; notice: string | null;
  // Set when the answer wins: the excerpt the result shows as the one that convinced the lead.
  convinced: { quote: string; at: number } | null;
};
