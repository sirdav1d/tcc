import { PEDAGOGY_FACT_REVEAL_RULES, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import type { IcpSegment } from "@/types/domain";
import type { IcpCriterionRef, IcpScenarioFacts, LevelEvidenceInput, LevelOneDisclosure, LevelOneIntents, PedagogyScenario } from "@/types/pedagogy";

type IcpScenario = PedagogyScenario & { icp: IcpScenarioFacts };
export type IcpEvidenceInput = LevelEvidenceInput & { intents: LevelOneIntents; scenario: IcpScenario };
export type IcpEvidenceResult = { observed: string[]; factIds: string[]; requestedFactIds: string[]; violations: string[]; requiredCriteria: string[] };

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

export function requestedIcpFactIds(icp: IcpScenarioFacts, asked: IcpCriterionRef[]) {
  return askedFacts(icp, asked);
}

function expectedDisclosureState(icp: IcpScenarioFacts, factId: string): LevelOneDisclosure["state"] | undefined {
  if (factId === CRITERIA_FACT.segment) return "confirmed";
  if (factId === CRITERIA_FACT.size) return icp.size === null ? undefined : "confirmed";
  const match = /^red-flag:(\d+)$/.exec(factId);
  if (!match || Number(match[1]) >= icp.criteria.redFlags.length) return undefined;
  return icp.failing === `redFlag:${match[1]}` ? "confirmed" : "denied";
}

export function validatedDisclosureFactIds(input: {
  scenario: PedagogyScenario & { icp: IcpScenarioFacts }; intents: LevelOneIntents; disclosures: LevelOneDisclosure[]; leadReplyText: string;
}) {
  const allowed = new Set(askedFacts(input.scenario.icp, input.intents.asked));
  const counts = new Map<string, number>();
  for (const disclosure of input.disclosures) counts.set(disclosure.factId, (counts.get(disclosure.factId) ?? 0) + 1);
  return [...new Set(input.disclosures.filter((disclosure) => {
    const quote = disclosure.quote.trim();
    return allowed.has(disclosure.factId)
      && counts.get(disclosure.factId) === 1
      && disclosure.state === expectedDisclosureState(input.scenario.icp, disclosure.factId)
      && disclosure.state !== "unclear"
      && quote.length > 0
      && quote.length <= 240
      && input.leadReplyText.includes(quote)
      && quoteMatchesFact(input.scenario.icp, disclosure.factId, disclosure.state, quote);
  }).map((disclosure) => disclosure.factId))];
}

function quoteMatchesFact(icp: IcpScenarioFacts, factId: string, state: LevelOneDisclosure["state"], quote: string) {
  const text = normalizeQuote(quote);
  if (factId === CRITERIA_FACT.segment) {
    const terms = icp.segment === "B2B" ? ["b2b", "empresa", "empresas", "pessoa juridica", "pj"]
      : ["b2c", "consumidor", "consumidores", "pessoa fisica", "pessoas fisicas", "uso pessoal", "uso proprio"];
    return containsAffirmedTerm(text, terms);
  }
  if (factId === CRITERIA_FACT.size) return icp.size !== null && new RegExp(`(?:^|\\D)${icp.size}(?:\\D|$)`).test(text);
  const index = /^red-flag:(\d+)$/.exec(factId)?.[1];
  const flag = index === undefined ? "" : normalizeQuote(icp.criteria.redFlags[Number(index)] ?? "");
  const resaleFlag = /revend|distribu|atacado/.test(flag);
  if (resaleFlag) {
    if (state === "confirmed") return /\b(revend|distribu|atacado)\w*\b/.test(text) && !/\b(?:nao|nunca)\b/.test(text);
    if (state === "denied") return /\b(nao|nao se aplica|nao fazemos|nao temos|nao entregamos|nao acontece)\b/.test(text)
      || /\b(?:uso|consumo)\s+(?:interno|proprio|pessoal)\b|\bconsumidor(?:a)? final\b/.test(text);
    return false;
  }
  if (/orcamento|preco|valor/.test(flag)) return matchesBudgetDisclosure(flag, text, state);
  if (/entrega|prazo/.test(flag)) return matchesDeliveryDisclosure(flag, text, state);
  if (state === "confirmed") return /\b(sim|isso mesmo|exatamente|se aplica|aplica-se|temos|fazemos|precisamos|entregamos)\b/.test(text);
  if (state === "denied") return /\b(nao|nao se aplica|nao fazemos|nao temos|nao entregamos|nao acontece)\b/.test(text);
  return false;
}

function matchesBudgetDisclosure(flag: string, text: string, state: LevelOneDisclosure["state"]) {
  const threshold = firstNumber(flag);
  const amount = firstNumber(text);
  const hasBudgetContext = /\b(?:orcamento|invest(?:ir|imento)|gastar|valor|pagar|por maquina)\b|r\$|\breais\b/.test(text);
  const uncertain = /\b(?:talvez|acho|penso|mais ou menos|por volta|cerca de|nao sei|sem definicao|ainda nao definido)\b/.test(text);
  if (threshold === null || amount === null || !hasBudgetContext || uncertain) return false;
  return state === "confirmed" ? amount < threshold : state === "denied" && amount >= threshold;
}

function matchesDeliveryDisclosure(flag: string, text: string, state: LevelOneDisclosure["state"]) {
  const threshold = firstNumber(flag);
  const duration = deliveryHours(text);
  if (threshold === null) return false;
  if (duration !== null) return state === "confirmed" ? duration < threshold : state === "denied" && duration >= threshold;
  return state === "denied" && /\b(?:nao\b.{0,50}\b(?:urgencia|urgente|rapido|pressa|imediato|as pressas)\b|sem pressa)\b/.test(text);
}

function firstNumber(text: string) {
  const match = /(?:^|\D)(\d+(?:[.,]\d+)?)(?=\D|$)/.exec(text);
  if (!match) return null;
  const value = match[1].includes(",") ? match[1].replace(/\./g, "").replace(",", ".") : match[1].replace(/\./g, "");
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function deliveryHours(text: string) {
  const match = /\b(\d+(?:[.,]\d+)?)\s*(h|horas?|dias?|semanas?)\b/.exec(text);
  if (!match) return null;
  const value = firstNumber(match[1]);
  if (value === null) return null;
  if (match[2].startsWith("dia")) return value * 24;
  if (match[2].startsWith("semana")) return value * 24 * 7;
  return value;
}

function containsAffirmedTerm(text: string, terms: string[]) {
  return terms.some((term) => {
    let position = text.indexOf(term);
    while (position >= 0) {
      const prefix = text.slice(Math.max(0, position - 45), position);
      if (!/\b(?:nao|nunca)\b/.test(prefix)) return true;
      position = text.indexOf(term, position + term.length);
    }
    return false;
  });
}

function normalizeQuote(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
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
  const requestedFactIds = askedFacts(icp, input.intents.asked);
  const disclosed = new Set(input.disclosedFactIds ?? []);
  const newFacts = requestedFactIds.filter((fact) => disclosed.has(fact) && !factsBefore.has(fact));
  const factsAfter = new Set([...factsBefore, ...newFacts]);
  const violations = decisionViolations(icp, input.intents, factsBefore);
  const decided = input.intents.decision !== "none" && violations.length === 0 && isDecisionCorrect(icp, input.intents, factsBefore);
  const reached = [...checkedRedFlagIds(icp, factsAfter), ...informationCriteria(icp, factsAfter), ...(decided ? ["fit-decision"] : [])];
  const seen = previousObservedIds(input);
  const observed = reached.filter((id) => !seen.has(id));
  const required = requiredAfter(icp, new Set([...seen, ...observed]));
  return { observed, factIds: newFacts, requestedFactIds, violations, requiredCriteria: required };
}

export function icpEvidenceFactIds(criterion: string, newFactIds: Set<string>): string[] {
  const own = criterion.startsWith(RED_FLAG_PREFIX) ? [criterion] : PEDAGOGY_FACT_REVEAL_RULES[criterion] ?? [];
  return own.filter((fact) => newFactIds.has(fact));
}

export function revealedIcpFacts(scenario: IcpScenario, revealedFactIds: string[]) {
  const { icp } = scenario;
  const revealed = new Set(revealedFactIds);
  const segment: { factId: string; value: IcpSegment } | undefined = revealed.has(CRITERIA_FACT.segment)
    ? { factId: CRITERIA_FACT.segment, value: icp.segment } : undefined;
  const size = revealed.has(CRITERIA_FACT.size) && icp.criteria.size && icp.size !== null
    ? { factId: CRITERIA_FACT.size, label: icp.criteria.size.label, value: icp.size } : undefined;
  const redFlags = redFlagIndexes(icp).filter((index) => revealed.has(redFlagFact(index)))
    .map((index) => ({ factId: redFlagFact(index), text: icp.criteria.redFlags[index], present: icp.failing === `redFlag:${index}` }));
  return { ...(segment ? { segment } : {}), ...(size ? { size } : {}), redFlags };
}
