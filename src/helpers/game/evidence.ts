import { PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { evaluateIcpEvidence, icpEvidenceFactIds, type IcpEvidenceInput, type IcpEvidenceResult } from "./icp-evidence";
import type { AssessmentEvidence, LevelEvidenceInput, LevelEvidenceResult } from "@/types/pedagogy";

export function evaluateLevelEvidence(input: LevelEvidenceInput): LevelEvidenceResult {
  const previousEvidence = input.previousEvidence.filter((item) => item.ruleVersion === PEDAGOGY_RULE_VERSION);
  const replay = previousEvidence.some((item) => item.sourceTurnId === input.sourceTurnId);
  const current = { ...input, previousEvidence };
  return recordEvidence(current, isIcpInput(current) ? evaluateIcpEvidence(current) : unreadTurn(current), replay);
}
// Level 1 is judged from AI-classified intents against the manager's ICP, frozen in the scenario.
function isIcpInput(input: LevelEvidenceInput): input is IcpEvidenceInput {
  return input.levelId === 1 && Boolean(input.scenario.icp) && Boolean(input.intents);
}
// A message nobody has read yet proves nothing and breaks no rule: what was pending stays pending.
function unreadTurn({ levelId }: LevelEvidenceInput): IcpEvidenceResult {
  return { observed: [], factIds: [], requestedFactIds: [], violations: [], requiredCriteria: PEDAGOGY_RUBRICS[levelId].criteria };
}
function recordEvidence(input: LevelEvidenceInput, result: IcpEvidenceResult, replay: boolean): LevelEvidenceResult {
  const newFacts = new Set(result.factIds);
  const prefix = (id: string) => `n${input.levelId}.${id}`;
  const observed = replay ? [] : result.observed.map((id) => evidenceFor(input, prefix(id), "observed", icpEvidenceFactIds(id, newFacts)));
  const seen = new Set([...input.previousEvidence, ...observed].filter(isObserved).map((item) => item.criterionId));
  const missing = result.requiredCriteria.map(prefix).filter((id) => !seen.has(id));
  const additions = replay ? [] : [...observed, ...missing.map((id) => evidenceFor(input, id, "missing", [])),
    ...result.violations.map((id) => evidenceFor(input, id, "violated", []))];
  const evidence = [...input.previousEvidence, ...additions];
  return { evidence, failureCodes: [...missing.map((id) => `missing:${id}`), ...result.violations.map((id) => `violated:${id}`)],
    revealedFactIds: [...new Set([...input.scenario.publicFactIds, ...evidence.filter(isObserved).flatMap((item) => item.factIds), ...result.requestedFactIds])],
    completed: input.levelId > 0 && missing.length === 0 && result.violations.length === 0 };
}
function isObserved(item: AssessmentEvidence) { return item.kind === "observed"; }
function evidenceFor(input: LevelEvidenceInput, id: string, kind: AssessmentEvidence["kind"], factIds: string[]): AssessmentEvidence {
  return { id: `${input.sourceTurnId}:${id}:${kind}`, criterionId: id,
    sourceTurnId: input.sourceTurnId, kind, ruleVersion: PEDAGOGY_RULE_VERSION, factIds };
}
