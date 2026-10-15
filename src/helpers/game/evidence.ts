import { PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { getEvidenceRules } from "./evidence-rules";
import { hasAssertedPredicate } from "./evidence-clauses";
import { assessCrmIdentity, hasConsistentCrm, normalizePedagogyText } from "./pedagogy-crm";
import { scenarioOpening } from "./scenarios";
import type { AssessmentEvidence, EvidenceRule, LevelEvidenceInput, LevelEvidenceResult } from "@/types/pedagogy";

export function evaluateLevelEvidence(input: LevelEvidenceInput): LevelEvidenceResult {
  const previous = input.previousEvidence.filter((item) => item.ruleVersion === PEDAGOGY_RULE_VERSION);
  const replay = previous.some((item) => item.sourceTurnId === input.sourceTurnId);
  const violations = findViolations(input);
  const recognized = violations.length ? [] : matchRules(input, previous);
  const additions = replay ? [] : buildAdditions(input, previous, recognized, violations);
  const evidence = [...previous, ...additions];
  const missing = missingCriteria(input, evidence);
  return { evidence, failureCodes: [...missing.map((id) => `missing:${id}`), ...violations.map((id) => `violated:${id}`)],
    revealedFactIds: [...new Set([...input.scenario.publicFactIds, ...evidence.filter(isObserved).flatMap((item) => item.factIds)])],
    claims: assessCrmIdentity({ ...input, previousEvidence: evidence }),
    newObserved: additions.filter(isObserved).length,
    completed: input.levelId > 0 && missing.length === 0 && violations.length === 0,
    reply: buildReply({ ...input, previousEvidence: previous }, recognized) };
}
function isObserved(item: AssessmentEvidence) { return item.kind === "observed"; }
function criterionId(input: LevelEvidenceInput, id: string) { return `n${input.levelId}.${id}`; }
function matchRules(input: LevelEvidenceInput, previous: AssessmentEvidence[]) {
  const sentences = splitStatements(input.message);
  const observed = new Set(previous.filter(isObserved).map((item) => item.criterionId));
  return getEvidenceRules(input.scenario).filter((rule) => {
    if (!rule.requires.every((id) => observed.has(criterionId(input, id)))) return false;
    return sentences.some((sentence) => {
      if (!rule.patterns.some((pattern) => pattern.test(sentence))) return false;
      return !rule.check || rule.check({ ...input, message: sentence });
    });
  });
}
function splitStatements(message: string): string[] {
  const normalized = normalizePedagogyText(message);
  // Reported/quoted/hypothetical and negated questions stay pending, never inferred as actions.
  if (/^(me disseram|se |talvez|nao (?:qual|quem|voces|quantas|podemos|entendo))/.test(normalized)) return [];
  if (/["“”]/.test(normalized)) return [];
  return normalized.split(/(?<=[?!])\s+|(?<=\.)\s+(?=[a-z])/).map((sentence) => sentence.trim());
}
function buildAdditions(input: LevelEvidenceInput, previous: AssessmentEvidence[], rules: EvidenceRule[], violations: string[]) {
  const seen = new Set(previous.filter(isObserved).map((item) => item.criterionId));
  const observed = rules.filter((rule) => !seen.has(criterionId(input, rule.id)))
    .map((rule) => evidenceFor(input, criterionId(input, rule.id), "observed", rule.factIds));
  const missing = missingCriteria(input, [...previous, ...observed])
    .map((id) => evidenceFor(input, id, "missing", []));
  return [...observed, ...missing, ...violations.map((id) => evidenceFor(input, id, "violated", []))];
}
function evidenceFor(input: LevelEvidenceInput, id: string, kind: AssessmentEvidence["kind"], factIds: string[]): AssessmentEvidence {
  return { id: `${input.sourceTurnId}:${id}:${kind}`, criterionId: id,
    sourceTurnId: input.sourceTurnId, kind, ruleVersion: PEDAGOGY_RULE_VERSION, factIds };
}
function missingCriteria(input: LevelEvidenceInput, evidence: AssessmentEvidence[]) {
  const observed = new Set(evidence.filter(isObserved).map((item) => item.criterionId));
  const missing = PEDAGOGY_RUBRICS[input.levelId].criteria.map((id) => criterionId(input, id)).filter((id) => !observed.has(id));
  const crmCriterion = { 4: "n4.crm-consistent", 5: "n5.handoff-complete" }[input.levelId as 4 | 5];
  if (crmCriterion && !hasConsistentCrm(input) && !missing.includes(crmCriterion)) missing.push(crmCriterion);
  return missing;
}
function findViolations(input: LevelEvidenceInput) {
  const clauses = splitStatements(input.message).flatMap((sentence) => sentence.split(/;+|\b(?:mas|porem|contudo)\b/));
  return [...new Set(clauses.flatMap((clause) => clauseViolations(input, clause.trim())))];
}
function clauseViolations(input: LevelEvidenceInput, text: string) {
  const violations: string[] = [];
  if (hasAssertedPredicate(text, /\b(?:sua objecao e ridicula|sua preocupacao nao faz sentido)\b/g)) violations.push("confrontation");
  if (hasAssertedPredicate(text, /\b(?:ofereco|vou oferecer|dou) (?:um )?desconto\b/g)) violations.push("automatic-discount");
  if (hasConflictingFitDecision(input, text)) violations.push("fit-decision");
  return violations;
}
function buildReply(input: LevelEvidenceInput, rules: EvidenceRule[]) {
  const replies = rules.map((rule) => rule.reply);
  if (!input.previousEvidence.length) replies.unshift(scenarioOpening(input.scenario));
  return replies.join(" ") || "Ainda preciso que você esclareça o ponto que deseja investigar.";
}

function hasConflictingFitDecision(input: LevelEvidenceInput, text: string) {
  if (input.levelId !== 1) return false;
  const excluded = input.scenario.segment === "B2C" || input.scenario.teamSize < 10;
  if (!excluded) return hasAssertedPredicate(text, /\bnao vou avancar esta oportunidade\b/g);
  return hasAssertedPredicate(text, /\b(?:vamos aprofundar a descoberta|vamos (?:marcar|agendar)\b[^.?!;]*\bcloser)\b/g);
}
