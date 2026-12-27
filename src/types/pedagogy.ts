import type { GameLevelId, IcpCriteria, IcpSegment, SalesTechnique } from "./domain";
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
  // Levels 4 and 5: the budget and the date the lead tells, chosen to match the offer that comes later.
  answers?: { budget?: string; delivery?: string };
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
  publicFactIds: string[];
  segment: IcpSegment; icp?: IcpScenarioFacts; leadCase?: LeadCase; negotiation?: NegotiationCase; sale?: SaleScenario;
};
export type LevelEvidenceInput = {
  levelId: GameLevelId; scenario: PedagogyScenario;
  previousEvidence: AssessmentEvidence[]; sourceTurnId: string;
  intents?: LevelOneIntents; decision?: LevelOneDecision | null;
  disclosedFactIds?: string[];
};
export type LevelEvidenceResult = {
  evidence: AssessmentEvidence[]; failureCodes: string[]; revealedFactIds: string[];
  completed: boolean;
};
export type LevelRubric = { technique: SalesTechnique; criteria: string[]; guidance: string };

// Level 2 free conversation: the lead knows the clues; only the server knows the need, the reason and which clues matter.
export type DiagnosisStage = "today" | "obstacle" | "impact";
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
type DiagnosisSubmission = { text: string; review: DiagnosisReview; comment: string };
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
  // The offered ones that only came in a message with too many conditions. Absent when there is none.
  listedIds?: string[];
  // Set when the answer wins: the excerpt the result shows as the one that convinced the lead.
  convinced: { quote: string; at: number } | null;
};

// Levels 4 and 5: one conversation in moments, each one played by the rules of the level that taught it.
export type SaleMoment = "profile" | "problem" | "offer" | "handoff";
// What the seller must do before the conversation goes on: it takes the place of the message field.
export type SaleGate = "decide" | "send-offer" | "report" | "schedule";
export type SaleFacts = { budget: number; decider: string; deadlineDays: number };
// `objectionLine` is what the lead says when the offer arrives.
export type SaleScenario = { facts: SaleFacts; objectionLine: string; meeting?: SaleMeeting };
// Level 5: the free times of the closer. `availability` is how the lead says which ones fit, so the player can choose.
export type MeetingSlot = { id: string; label: string; fits: boolean };
export type SaleMeeting = { slots: MeetingSlot[]; availability: string };
// The six fields the seller fills in. `notes` holds the objection and the condition that was agreed.
export type CrmFieldId = "contactName" | "budget" | "authority" | "pain" | "timing" | "notes";
export type CrmFieldReview = { field: CrmFieldId; verdict: "right" | "wrong" | "not-said" };
export type HandoffReport = { text: string; approved: boolean; notice: string | null };
// What the seller handed over to the closer: every report sent, the CRM as it was in the last one, and the times tried.
export type HandoffProgress = { reports: HandoffReport[]; crm: CrmFieldReview[]; triedSlotIds: string[]; slotId: string | null };
// The parts of the case the AI writes, in the voice of the lead.
// `problem` is what goes wrong and `impact` what it costs, told by the AI with the routine of this lead. Without them, the written facts of the
// case stay.
export type SaleVoice = { opening: string; objection: string; product: string; routine: string; problem?: string; impact?: string; closing: { won: string; lost: string } };
// The whole case before it has a voice: the server decides every fact, number and condition.
export type SaleSkeleton = {
  icp: IcpScenarioFacts; leadCase: Omit<LeadCase, "routine">; negotiation: Omit<NegotiationCase, "routine" | "closing">;
  facts: SaleFacts; pain: string;
};
// Kept in the attempt's pedagogy state. `startedAt` is how many messages the conversation had when each moment began.
export type SaleProgress = { moment: SaleMoment; gate: SaleGate | null; startedAt: Partial<Record<SaleMoment, number>> };
// What happened in the turn, already judged by the rules of its moment. `messages` counts the ones the conversation has after it.
export type SaleTurnFacts = {
  levelId: 4 | 5; kind: "message" | "diagnosis" | "offer" | "schedule" | LevelOneDecision; messages: number;
  profileClosed?: boolean; fits?: boolean; diagnosisMoment?: ConversationMoment;
  negotiationOutcome?: "active" | "won" | "lost"; report?: { approved: boolean; lost: boolean }; slotFits?: boolean;
};
