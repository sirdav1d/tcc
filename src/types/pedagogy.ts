import type { CrmState, GameLevelId, SalesTechnique } from "./domain";
import type { ArenaPhase } from "./simulation";

export type AssessmentEvidence = {
  id: string; criterionId: string; sourceTurnId: string;
  kind: "observed" | "missing" | "violated"; ruleVersion: "pedagogy-v2";
  factIds: string[];
};
// Private exercise facts, never a claim about the tenant's actual customers.
export type PedagogyScenario = {
  id: string; ruleVersion: "pedagogy-v2"; catalogVersion: 2;
  levelId: GameLevelId; phase: ArenaPhase; context: { market: string; offering: string };
  identity: { company: { id: string; name: string }; contact: { name: string; role: string } };
  publicFactIds: string[]; revealRules: Record<string, string[]>;
  segment: "B2B" | "B2C"; teamSize: number;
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
  message: string; crm?: Partial<CrmState>;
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
