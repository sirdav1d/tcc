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
// Why a level one decision was not accepted, without revealing whether the lead is approvable.
export type LevelOneDecisionNotice = "incomplete" | "mismatch";
export type LevelOneSupport = "guided" | "independent" | "assisted" | "ended";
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
  segment: "B2B" | "B2C"; teamSize: number; icp?: IcpScenarioFacts;
  cause: "training" | "material"; objection: "adoption" | "implementation";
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
  message: string; crm?: Partial<CrmState>; intents?: LevelOneIntents;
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
