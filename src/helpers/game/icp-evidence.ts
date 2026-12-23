import {
  BUDGET_LIMIT_RATIOS,
  BUDGET_TICKET_SPREAD,
  DELIVERY_ANSWER_RATIOS,
  HEDGE_CLEAR_MARGIN,
  PEDAGOGY_FACT_REVEAL_RULES,
  PEDAGOGY_RUBRICS,
} from "@/constants/pedagogy";
import { pick, stableHash } from "@/helpers/game/personas";
import {
  normalizeText,
  redFlagKind,
  RESALE_WORDS,
} from "@/helpers/game/red-flags";
import type { IcpSegment } from "@/types/domain";
import type {
  IcpCriterionRef,
  IcpScenarioFacts,
  LevelEvidenceInput,
  LevelOneDecisionNotice,
  LevelOneDisclosure,
  LevelOneIntents,
  LevelOnePurchase,
  PedagogyScenario,
} from "@/types/pedagogy";

type IcpScenario = PedagogyScenario & { icp: IcpScenarioFacts };
export type IcpEvidenceInput = LevelEvidenceInput & {
  intents: LevelOneIntents;
  scenario: IcpScenario;
};
export type IcpEvidenceResult = {
  observed: string[];
  factIds: string[];
  requestedFactIds: string[];
  violations: string[];
  requiredCriteria: string[];
};

const LEVEL_ONE_PREFIX = "n1.";
const RED_FLAG_PREFIX = "red-flag:";
const RED_FLAG_REF = /^redFlag:(\d+)$/;
const CRITERIA_FACT: Record<string, string> = {
  segment: "customer-segment",
  size: "sales-team-size",
};
const FAILING_CRITERION: Record<string, string> = {
  segment: "segment-confirmed",
  size: "size-confirmed",
};

// Matched against normalized text. "o pessoal" means a group of people, not a personal purchase.
const SEGMENT_TERMS: Record<IcpSegment, RegExp> = {
  B2B: /b2b|empresa|pessoa juridica|pj/g,
  B2C: /b2c|consumidor|pessoas? fisicas?|uso (?:proprio|meu)|(?<!\b(?:o|ao|do|no|pro) )\bpessoal\b|\b(?:para|pra) mim mesm[oa]\b|\be (?:so )?(?:para|pra) mim\b/g,
};
const PURCHASE_USE_SEGMENT: Record<LevelOnePurchase["use"], IcpSegment | null> =
  {
    "company-use": "B2B",
    company: "B2B",
    "personal-use": "B2C",
    "not-said": null,
  };

const OWN_USE =
  /\b(?:uso|consumo) (?:interno|proprio|pessoal|meu)\b|\bconsumidora? final\b/;
const TEAM_WORDS =
  /\b(?:pessoas?|vendedor(?:es|as?)?|funcionari[oa]s?|colaborador(?:es|as?)?|equipe|time|somos)\b/;

function redFlagFact(index: number) {
  return `${RED_FLAG_PREFIX}${index}`;
}
function redFlagIndexes(icp: IcpScenarioFacts) {
  return icp.criteria.redFlags.map((_, index) => index);
}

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
  return [
    ...new Set(
      asked.filter((ref) => isApplicableRef(icp, ref)).map(factForRef),
    ),
  ];
}

export function requestedIcpFactIds(
  icp: IcpScenarioFacts,
  asked: IcpCriterionRef[],
) {
  return askedFacts(icp, asked);
}

function expectedDisclosureState(
  icp: IcpScenarioFacts,
  factId: string,
): LevelOneDisclosure["state"] | undefined {
  if (factId === CRITERIA_FACT.segment) return "confirmed";
  if (factId === CRITERIA_FACT.size)
    return icp.size === null ? undefined : "confirmed";
  const match = /^red-flag:(\d+)$/.exec(factId);
  if (!match || Number(match[1]) >= icp.criteria.redFlags.length)
    return undefined;
  return icp.failing === `redFlag:${match[1]}` ? "confirmed" : "denied";
}

// The AI sometimes cites an earlier answer. The quote then becomes the sentence of the current reply that answers the criterion.
export function withCurrentReplyQuote(
  icp: IcpScenarioFacts,
  disclosures: LevelOneDisclosure[],
  leadReplyText: string,
  requestedFactIds: string[],
) {
  const requested = new Set(requestedFactIds);
  const sentences = leadReplyText.split(/(?<=[.!?])\s+|\n+/);
  return disclosures.map((disclosure) => {
    if (
      !requested.has(disclosure.factId) ||
      leadReplyText.includes(disclosure.quote)
    )
      return disclosure;
    const expected = expectedDisclosureState(icp, disclosure.factId);
    const quote =
      expected &&
      sentences.find(
        (sentence) =>
          (requested.size === 1 ||
            namesCriterion(icp, disclosure.factId, sentence)) &&
          quoteMatchesFact(icp, disclosure.factId, expected, sentence),
      );
    return quote ? { ...disclosure, quote } : disclosure;
  });
}

// The lead often says who will use the purchase without being asked. The AI reads the sentence; the code only accepts a
// statement about the purchase that is literally in the reply and agrees with the scenario. Budget and delivery stay out: the lead only gets those numbers when asked.
export function purchaseUseAnswers(
  icp: IcpScenarioFacts,
  { quote: rawQuote, topic, tone, use }: LevelOnePurchase,
  leadReplyText: string,
): LevelOneDisclosure[] {
  const quote = rawQuote.trim();
  if (
    topic !== "who-will-use" ||
    tone !== "stated" ||
    PURCHASE_USE_SEGMENT[use] !== icp.segment ||
    !quote ||
    !leadReplyText.includes(quote)
  )
    return [];
  const ownUse = redFlagIndexes(icp)
    .map(redFlagFact)
    .filter(
      (factId) =>
        use !== "company" &&
        redFlagKind(redFlagText(icp, factId)) === "resale" &&
        expectedDisclosureState(icp, factId) === "denied",
    );
  return [
    { factId: CRITERIA_FACT.segment, state: "confirmed", quote },
    ...ownUse.map((factId) => ({ factId, state: "denied" as const, quote })),
  ];
}

// After a question about several criteria, "não tenho pressa" must not also answer the resale one.
function namesCriterion(
  icp: IcpScenarioFacts,
  factId: string,
  sentence: string,
) {
  if (factId === CRITERIA_FACT.segment) return true;
  const text = normalizeText(sentence);
  if (factId === CRITERIA_FACT.size) return TEAM_WORDS.test(text);
  const kind = redFlagKind(redFlagText(icp, factId));
  return kind === "resale"
    ? RESALE_WORDS.test(text) || OWN_USE.test(text)
    : kind !== "other";
}

function redFlagText(icp: IcpScenarioFacts, factId: string) {
  return normalizeText(
    icp.criteria.redFlags[Number(factId.slice(RED_FLAG_PREFIX.length))] ?? "",
  );
}

export function validatedDisclosureFactIds(input: {
  scenario: PedagogyScenario & { icp: IcpScenarioFacts };
  intents: LevelOneIntents;
  disclosures: LevelOneDisclosure[];
  leadReplyText: string;
}) {
  const counts = new Map<string, number>();
  for (const disclosure of input.disclosures)
    counts.set(disclosure.factId, (counts.get(disclosure.factId) ?? 0) + 1);
  return [
    ...new Set(
      input.disclosures
        .filter((disclosure) => {
          const quote = disclosure.quote.trim();
          const expected = expectedDisclosureState(
            input.scenario.icp,
            disclosure.factId,
          );
          // The AI label is not the gatekeeper: the literal quote must match the state the frozen scenario implies.
          return (
            expected !== undefined &&
            counts.get(disclosure.factId) === 1 &&
            quote.length > 0 &&
            quote.length <= 240 &&
            input.leadReplyText.includes(quote) &&
            (disclosure.state === "unclear" || disclosure.state === expected) &&
            quoteMatchesFact(
              input.scenario.icp,
              disclosure.factId,
              expected,
              quote,
            )
          );
        })
        .map((disclosure) => disclosure.factId),
    ),
  ];
}

function quoteMatchesFact(
  icp: IcpScenarioFacts,
  factId: string,
  state: LevelOneDisclosure["state"],
  quote: string,
) {
  const text = normalizeText(quote);
  if (factId === CRITERIA_FACT.segment) {
    return affirmedMentions(text, SEGMENT_TERMS[icp.segment]).some(Boolean);
  }
  if (factId === CRITERIA_FACT.size)
    return (
      icp.size !== null &&
      new RegExp(`(?:^|\\D)${icp.size}(?:\\D|$)`).test(text)
    );
  const flag = redFlagText(icp, factId);
  const kind = redFlagKind(flag);
  if (kind === "resale") return matchesResaleDisclosure(text, state);
  if (kind === "budget") return matchesBudgetDisclosure(flag, text, state);
  if (kind === "delivery") return matchesDeliveryDisclosure(flag, text, state);
  if (state === "confirmed")
    return /\b(sim|isso mesmo|exatamente|se aplica|aplica-se|temos|fazemos|precisamos|entregamos)\b/.test(
      text,
    );
  if (state === "denied")
    return (
      !isUncertaintyNonAnswer(text) &&
      /\b(nao|nao se aplica|nao fazemos|nao temos|nao entregamos|nao acontece)\b/.test(
        text,
      )
    );
  return false;
}

function matchesResaleDisclosure(
  text: string,
  state: LevelOneDisclosure["state"],
) {
  const withoutResale = /\bsem (?:revend|distribu|atacado)/.test(text);
  if (state === "confirmed") {
    const mentions = affirmedMentions(text, /revend|distribu|atacado/g);
    return mentions.length > 0 && !withoutResale && mentions.every(Boolean);
  }
  return (
    state === "denied" &&
    !isUncertaintyNonAnswer(text) &&
    (withoutResale || /\bnao\b/.test(text) || OWN_USE.test(text))
  );
}

// A vague non-answer ("não sei ainda", "talvez") must never satisfy a denial branch.
function isUncertaintyNonAnswer(text: string) {
  return /\bnao\s+sei\b/.test(text) || /\btalvez\b/.test(text);
}

function hasUncertaintyMarker(text: string) {
  return (
    /\b(?:talvez|acho|penso|mais ou menos|por volta|em torno de|aproximadamente|cerca de|coisa de|nao sei|sem definicao|ainda nao definido)\b/.test(
      text,
    ) || /\b(?:uns|umas|perto de) (?:r\$ ?)?\d/.test(text)
  );
}

// Exact values use the threshold itself; hedged values must clear it by HEDGE_CLEAR_MARGIN.
function matchesThresholdSide(
  value: number,
  threshold: number,
  state: LevelOneDisclosure["state"],
  hedged: boolean,
) {
  if (hedged) {
    return state === "confirmed"
      ? value <= threshold * (1 - HEDGE_CLEAR_MARGIN)
      : state === "denied" && value >= threshold * (1 + HEDGE_CLEAR_MARGIN);
  }
  return state === "confirmed"
    ? value < threshold
    : state === "denied" && value >= threshold;
}

function matchesBudgetDisclosure(
  flag: string,
  text: string,
  state: LevelOneDisclosure["state"],
) {
  const threshold = firstNumber(flag);
  const amount = firstNumber(text);
  const hasBudgetContext =
    /\b(?:orcamento|invest(?:ir|imento)|gastar|valor|pagar|por maquina)\b|r\$|\breais\b/.test(
      text,
    );
  if (threshold === null || amount === null || !hasBudgetContext) return false;
  return matchesThresholdSide(
    amount,
    threshold,
    state,
    hasUncertaintyMarker(text),
  );
}

function matchesDeliveryDisclosure(
  flag: string,
  text: string,
  state: LevelOneDisclosure["state"],
) {
  const threshold = deliveryHours(flag) ?? firstNumber(flag);
  const duration = deliveryHours(text);
  if (threshold === null) return false;
  if (duration !== null)
    return matchesThresholdSide(
      duration,
      threshold,
      state,
      hasUncertaintyMarker(text),
    );
  return (
    state === "denied" &&
    /\b(?:nao\b.{0,50}\b(?:urgencia|urgente|rapido|pressa|imediato|as pressas)\b|sem pressa)\b/.test(
      text,
    )
  );
}

// Limits that firstNumber cannot read as "below this value".
const UNREADABLE_LIMIT =
  /\d\s*(?:mil|k\b)|\b(?:acima|mais de|maior|superior)\b/;

// Left to the AI, the lead tends to repeat the limit itself ("uns R$ 800"), which proves nothing and leaves the criterion pending.
// Drawn from the scenario id, so the lead keeps the same answer for the whole conversation.
function redFlagAnswer(
  flag: string,
  present: boolean,
  scenarioId: string,
  averageTicket: number,
) {
  if (UNREADABLE_LIMIT.test(flag)) return undefined;
  const kind = redFlagKind(flag);
  const hash = stableHash(`${scenarioId}:${kind}`);
  if (kind === "budget")
    return budgetAnswer(firstNumber(flag), present, hash, averageTicket);
  return kind === "delivery"
    ? deliveryAnswer(deliveryHours(flag), present, hash)
    : undefined;
}

function budgetAnswer(
  limit: number | null,
  present: boolean,
  hash: number,
  averageTicket: number,
) {
  if (limit === null) return undefined;
  const [low, high] = budgetRange(limit, present, averageTicket);
  const step = high >= 1_000 ? 50 : high >= 100 ? 10 : 1;
  const first = Math.ceil(low / step);
  const count = Math.floor(high / step) - first + 1;
  return count > 0
    ? `R$ ${((first + (Math.abs(hash) % count)) * step).toLocaleString("pt-BR")}`
    : undefined;
}

function budgetRange(limit: number, present: boolean, averageTicket: number) {
  const [nearLow, nearHigh] = BUDGET_LIMIT_RATIOS[
    present ? "present" : "absent"
  ].map((ratio) => limit * ratio);
  const ticketLow = averageTicket * (1 - BUDGET_TICKET_SPREAD);
  const ticketHigh = averageTicket * (1 + BUDGET_TICKET_SPREAD);
  const low = present ? ticketLow : Math.max(ticketLow, nearLow);
  const high = present ? Math.min(ticketHigh, nearHigh) : ticketHigh;
  return averageTicket > 0 && low <= high ? [low, high] : [nearLow, nearHigh];
}

function deliveryAnswer(limit: number | null, present: boolean, hash: number) {
  if (limit === null) return undefined;
  const hours =
    limit * pick(DELIVERY_ANSWER_RATIOS[present ? "present" : "absent"], hash);
  const round = present ? Math.floor : Math.ceil;
  return hours < 48 ? `${round(hours)} horas` : `${round(hours / 24)} dias`;
}

function firstNumber(text: string) {
  const match = /(?:^|\D)(\d+(?:[.,]\d+)?)(?=\D|$)/.exec(text);
  if (!match) return null;
  const value = match[1].includes(",")
    ? match[1].replace(/\./g, "").replace(",", ".")
    : match[1].replace(/\./g, "");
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

// A negation only counts inside the same clause: "não, é para uso pessoal" affirms the term.
function affirmedMentions(text: string, terms: RegExp) {
  return [...text.matchAll(terms)].map(({ index }) => {
    const clause =
      text
        .slice(Math.max(0, index - 45), index)
        .split(/[,.;:!?]/)
        .at(-1) ?? "";
    return !/\b(?:nao|nunca)\b/.test(clause);
  });
}

function checkedRedFlagIds(icp: IcpScenarioFacts, facts: Set<string>) {
  return redFlagIndexes(icp)
    .filter((index) => facts.has(redFlagFact(index)))
    .map(redFlagFact);
}

// Criteria that the revealed facts satisfy; criteria that do not apply to the tenant are satisfied from the start.
function informationCriteria(
  icp: IcpScenarioFacts,
  facts: Set<string>,
): string[] {
  const done: string[] = [];
  if (facts.has(CRITERIA_FACT.segment)) done.push("segment-confirmed");
  if (icp.size === null || facts.has(CRITERIA_FACT.size))
    done.push("size-confirmed");
  if (checkedRedFlagIds(icp, facts).length === icp.criteria.redFlags.length)
    done.push("redflags-checked");
  return done;
}

function isDecisionCorrect(
  icp: IcpScenarioFacts,
  intents: LevelOneIntents,
  factsBefore: Set<string>,
) {
  if (intents.decision === "advance") {
    return (
      icp.failing === null && informationCriteria(icp, factsBefore).length === 3
    );
  }
  return (
    icp.failing !== null &&
    intents.reason === icp.failing &&
    factsBefore.has(factForRef(icp.failing))
  );
}

// Uses only the facts known before the message, like isDecisionCorrect. "mismatch" means the decision contradicts what is already known.
export function icpDecisionNotice(
  input: IcpEvidenceInput,
): LevelOneDecisionNotice | null {
  const { icp } = input.scenario;
  const factsBefore = previousFacts(input);
  if (
    input.intents.decision === "none" ||
    isDecisionCorrect(icp, input.intents, factsBefore)
  )
    return null;
  const failingKnown =
    icp.failing !== null && factsBefore.has(factForRef(icp.failing));
  const allCriteriaKnown = informationCriteria(icp, factsBefore).length === 3;
  return failingKnown || allCriteriaKnown ? "mismatch" : "incomplete";
}

function decisionViolations(
  icp: IcpScenarioFacts,
  intents: LevelOneIntents,
  factsBefore: Set<string>,
) {
  const violations: string[] = [];
  const wrongAdvance = intents.decision === "advance" && icp.failing !== null;
  const wrongDisqualify =
    intents.decision === "disqualify" &&
    !isDecisionCorrect(icp, intents, factsBefore);
  if (wrongAdvance || wrongDisqualify) violations.push("fit-decision");
  if (!intents.respectful) violations.push("confrontation");
  return violations;
}

function previousObservedIds(input: LevelEvidenceInput) {
  return new Set(
    input.previousEvidence
      .filter((item) => item.kind === "observed")
      .map((item) => item.criterionId.slice(LEVEL_ONE_PREFIX.length)),
  );
}

function previousFacts(input: LevelEvidenceInput) {
  return new Set(
    input.previousEvidence
      .filter((item) => item.kind === "observed")
      .flatMap((item) => item.factIds),
  );
}

function requiredAfter(icp: IcpScenarioFacts, observed: Set<string>) {
  const all = [...PEDAGOGY_RUBRICS[1].criteria];
  if (icp.failing === null || !observed.has("fit-decision")) return all;
  const failingCriterion = FAILING_CRITERION[icp.failing];
  return failingCriterion
    ? ["fit-decision", failingCriterion]
    : ["fit-decision"];
}

export function evaluateIcpEvidence(
  input: IcpEvidenceInput,
): IcpEvidenceResult {
  const { icp } = input.scenario;
  const factsBefore = previousFacts(input);
  const requestedFactIds = askedFacts(icp, input.intents.asked);
  const disclosed = new Set(input.disclosedFactIds ?? []);
  const applicableFactIds = new Set([
    CRITERIA_FACT.segment,
    ...(icp.size === null ? [] : [CRITERIA_FACT.size]),
    ...redFlagIndexes(icp).map(redFlagFact),
  ]);
  // disclosedFactIds arrive quote-gated by validatedDisclosureFactIds; asked only gates prompt revelation.
  const newFacts = [...disclosed].filter(
    (fact) => applicableFactIds.has(fact) && !factsBefore.has(fact),
  );
  const factsAfter = new Set([...factsBefore, ...newFacts]);
  const violations = decisionViolations(icp, input.intents, factsBefore);
  const decided =
    input.intents.decision !== "none" &&
    violations.length === 0 &&
    isDecisionCorrect(icp, input.intents, factsBefore);
  const reached = [
    ...checkedRedFlagIds(icp, factsAfter),
    ...informationCriteria(icp, factsAfter),
    ...(decided ? ["fit-decision"] : []),
  ];
  const seen = previousObservedIds(input);
  const observed = reached.filter((id) => !seen.has(id));
  const required = requiredAfter(icp, new Set([...seen, ...observed]));
  return {
    observed,
    factIds: newFacts,
    requestedFactIds,
    violations,
    requiredCriteria: required,
  };
}

export function icpEvidenceFactIds(
  criterion: string,
  newFactIds: Set<string>,
): string[] {
  const own = criterion.startsWith(RED_FLAG_PREFIX)
    ? [criterion]
    : (PEDAGOGY_FACT_REVEAL_RULES[criterion] ?? []);
  return own.filter((fact) => newFactIds.has(fact));
}

export function revealedIcpFacts(
  scenario: IcpScenario,
  revealedFactIds: string[],
  averageTicket = 0,
) {
  const { icp } = scenario;
  const revealed = new Set(revealedFactIds);
  const segment: { factId: string; value: IcpSegment } | undefined =
    revealed.has(CRITERIA_FACT.segment)
      ? { factId: CRITERIA_FACT.segment, value: icp.segment }
      : undefined;
  const size =
    revealed.has(CRITERIA_FACT.size) && icp.criteria.size && icp.size !== null
      ? {
          factId: CRITERIA_FACT.size,
          label: icp.criteria.size.label,
          value: icp.size,
        }
      : undefined;
  const redFlags = redFlagIndexes(icp)
    .filter((index) => revealed.has(redFlagFact(index)))
    .map((index) => {
      const present = icp.failing === `redFlag:${index}`;
      const answer = redFlagAnswer(
        normalizeText(icp.criteria.redFlags[index]),
        present,
        scenario.id,
        averageTicket,
      );
      return {
        factId: redFlagFact(index),
        text: icp.criteria.redFlags[index],
        present,
        ...(answer ? { answer } : {}),
      };
    });
  return {
    ...(segment ? { segment } : {}),
    ...(size ? { size } : {}),
    redFlags,
  };
}
