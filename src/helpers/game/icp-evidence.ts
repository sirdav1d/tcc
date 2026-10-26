import { PEDAGOGY_FACT_REVEAL_RULES, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import type { IcpSegment } from "@/types/domain";
import type { IcpCriterionRef, IcpScenarioFacts, LevelEvidenceInput, LevelOneIntents, PedagogyScenario } from "@/types/pedagogy";

type IcpScenario = PedagogyScenario & { icp: IcpScenarioFacts };
export type IcpEvidenceInput = LevelEvidenceInput & { intents: LevelOneIntents; scenario: IcpScenario };
export type IcpEvidenceResult = { observed: string[]; factIds: string[]; violations: string[]; requiredCriteria: string[] };

const LEVEL_ONE_PREFIX = "n1.";
const RED_FLAG_PREFIX = "red-flag:";
const RED_FLAG_REF = /^redFlag:(\d+)$/;
const CRITERIA_FACT: Record<string, string> = { segment: "customer-segment", size: "sales-team-size" };
const FAILING_CRITERION: Record<string, string> = { segment: "segment-confirmed", size: "size-confirmed" };

function redFlagFact(index: number) { return `${RED_FLAG_PREFIX}${index}`; }
function redFlagIndexes(icp: IcpScenarioFacts) { return icp.criteria.redFlags.map((_, index) => index); }

function factForRef(ref: IcpCriterionRef): string {
  const match = RED_FLAG_REF.exec(ref);
  return match ? redFlagFact(Number(match[1])) : CRITERIA_FACT[ref];
}

function isApplicableRef(icp: IcpScenarioFacts, ref: string) {
  if (ref === "segment") return true;
  if (ref === "size") return icp.size !== null;
  const match = RED_FLAG_REF.exec(ref);
  return match !== null && Number(match[1]) < icp.criteria.redFlags.length;
}

// Unknown or inapplicable references from the classifier are dropped, never trusted.
function askedFacts(icp: IcpScenarioFacts, asked: IcpCriterionRef[]): string[] {
  return [...new Set(asked.filter((ref) => isApplicableRef(icp, ref)).map(factForRef))];
}

function checkedRedFlagIds(icp: IcpScenarioFacts, facts: Set<string>) {
  return redFlagIndexes(icp).filter((index) => facts.has(redFlagFact(index))).map(redFlagFact);
}

// Criteria that the revealed facts satisfy; criteria that do not apply to the tenant are satisfied from the start.
function informationCriteria(icp: IcpScenarioFacts, facts: Set<string>): string[] {
  const done: string[] = [];
  if (facts.has(CRITERIA_FACT.segment)) done.push("segment-confirmed");
  if (icp.size === null || facts.has(CRITERIA_FACT.size)) done.push("size-confirmed");
  if (checkedRedFlagIds(icp, facts).length === icp.criteria.redFlags.length) done.push("redflags-checked");
  return done;
}

function isDecisionCorrect(icp: IcpScenarioFacts, intents: LevelOneIntents, factsBefore: Set<string>) {
  if (intents.decision === "advance") {
    return icp.failing === null && informationCriteria(icp, factsBefore).length === 3;
  }
  return icp.failing !== null && intents.reason === icp.failing && factsBefore.has(factForRef(icp.failing));
}

function decisionViolations(icp: IcpScenarioFacts, intents: LevelOneIntents, factsBefore: Set<string>) {
  const violations: string[] = [];
  const wrongAdvance = intents.decision === "advance" && icp.failing !== null;
  const wrongDisqualify = intents.decision === "disqualify" && !isDecisionCorrect(icp, intents, factsBefore);
  if (wrongAdvance || wrongDisqualify) violations.push("fit-decision");
  if (!intents.respectful) violations.push("confrontation");
  return violations;
}

function previousObservedIds(input: LevelEvidenceInput) {
  return new Set(input.previousEvidence.filter((item) => item.kind === "observed")
    .map((item) => item.criterionId.slice(LEVEL_ONE_PREFIX.length)));
}

function previousFacts(input: LevelEvidenceInput) {
  return new Set(input.previousEvidence.filter((item) => item.kind === "observed").flatMap((item) => item.factIds));
}

function requiredAfter(icp: IcpScenarioFacts, observed: Set<string>) {
  const all = [...PEDAGOGY_RUBRICS[1].criteria];
  if (icp.failing === null || !observed.has("fit-decision")) return all;
  const failingCriterion = FAILING_CRITERION[icp.failing];
  return failingCriterion ? ["fit-decision", failingCriterion] : ["fit-decision"];
}

export function evaluateIcpEvidence(input: IcpEvidenceInput): IcpEvidenceResult {
  const { icp } = input.scenario;
  const factsBefore = previousFacts(input);
  const newFacts = askedFacts(icp, input.intents.asked).filter((fact) => !factsBefore.has(fact));
  const factsAfter = new Set([...factsBefore, ...newFacts]);
  const violations = decisionViolations(icp, input.intents, factsBefore);
  const decided = input.intents.decision !== "none" && violations.length === 0 && isDecisionCorrect(icp, input.intents, factsBefore);
  const reached = [...checkedRedFlagIds(icp, factsAfter), ...informationCriteria(icp, factsAfter), ...(decided ? ["fit-decision"] : [])];
  const seen = previousObservedIds(input);
  const observed = reached.filter((id) => !seen.has(id));
  const required = requiredAfter(icp, new Set([...seen, ...observed]));
  return { observed, factIds: newFacts, violations, requiredCriteria: required };
}

export function icpEvidenceFactIds(criterion: string, newFactIds: Set<string>): string[] {
  const own = criterion.startsWith(RED_FLAG_PREFIX) ? [criterion] : PEDAGOGY_FACT_REVEAL_RULES[criterion] ?? [];
  return own.filter((fact) => newFactIds.has(fact));
}

export function revealedIcpFacts(scenario: IcpScenario, revealedFactIds: string[]) {
  const { icp } = scenario;
  const revealed = new Set(revealedFactIds);
  const segment: IcpSegment | undefined = revealed.has(CRITERIA_FACT.segment) ? icp.segment : undefined;
  const size = revealed.has(CRITERIA_FACT.size) && icp.criteria.size && icp.size !== null
    ? { label: icp.criteria.size.label, value: icp.size } : undefined;
  const redFlags = redFlagIndexes(icp).filter((index) => revealed.has(redFlagFact(index)))
    .map((index) => ({ text: icp.criteria.redFlags[index], present: icp.failing === `redFlag:${index}` }));
  return { ...(segment ? { segment } : {}), ...(size ? { size } : {}), redFlags };
}
