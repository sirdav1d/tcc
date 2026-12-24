import { DIAGNOSIS_COUNT_LIMITS, DIAGNOSIS_IMPACT_RANGE, PEDAGOGY_RUBRICS, SUMMARY_PART_LABELS } from "@/constants/pedagogy";
import { briefingList } from "@/helpers/tenant-config/brief";
import { normalizePedagogyText } from "./pedagogy-crm";
import type { IcpEvidenceResult } from "./icp-evidence";
import type { SimulationInput } from "@/types/domain";
import type {
  AssessmentEvidence,
  DiagnosisCase,
  DiagnosisFactRef,
  DiagnosisPeriod,
  LevelEvidenceInput,
  LevelTwoIntents,
  PedagogyScenario,
  SummaryMatch,
  SummaryPart,
} from "@/types/pedagogy";

export type DiagnosisEvidenceInput = LevelEvidenceInput & {
  diagnosisIntents: LevelTwoIntents;
  scenario: PedagogyScenario & { diagnosis: DiagnosisCase };
};
// The turn and its evaluation judge the same message; null when the attempt is not a classified Level 2 one.
export function diagnosisInputFrom(input: SimulationInput): DiagnosisEvidenceInput | null {
  const { scenario, diagnosisIntents } = input;
  if (input.levelId !== 2 || !scenario?.diagnosis || !diagnosisIntents) return null;
  return { levelId: 2, scenario: { ...scenario, diagnosis: scenario.diagnosis }, previousEvidence: input.previousEvidence ?? [],
    sourceTurnId: input.sourceTurnId ?? input.sessionId, message: input.message, diagnosisIntents, disclosedFactIds: input.disclosedFactIds };
}
export type SummaryOutcome = "confirmed" | "early-summary" | "incomplete-summary" | "wrong-summary";
type Summary = LevelTwoIntents["summary"];

const FACT_BY_REF: Record<DiagnosisFactRef, string> = {
  cause: "pain-cause",
  consequence: "pain-consequence",
  impact: "pain-impact",
};
const REF_BY_FACT: Record<string, DiagnosisFactRef> = {
  "pain-cause": "cause",
  "pain-consequence": "consequence",
  "pain-impact": "impact",
};
const CRITERION_BY_FACT: Record<string, string> = {
  "pain-cause": "cause-investigated",
  "pain-consequence": "consequence-investigated",
  "pain-impact": "impact-measured",
};
const DIAGNOSIS_FACTS = Object.keys(REF_BY_FACT);
const SUMMARY_FACT = "pain-summary";
const LEVEL_TWO_PREFIX = /^n2\./;

export function requestedDiagnosisFactIds(asked: DiagnosisFactRef[]): string[] {
  return [...new Set(asked.map((ref) => FACT_BY_REF[ref]))];
}

// Known facts are the ones observed in turns before this message, so the summary is judged on what the lead already said.
function knownFacts(previousEvidence: AssessmentEvidence[]) {
  return new Set(previousEvidence.filter((item) => item.kind === "observed").flatMap((item) => item.factIds));
}

function allFactsKnown(previousEvidence: AssessmentEvidence[]) {
  const known = knownFacts(previousEvidence);
  return DIAGNOSIS_FACTS.every((factId) => known.has(factId));
}

// The guess is read against the facts known before this message, so repeating an answer is never a guess.
function guessedRefs({ summary }: LevelTwoIntents, match: "matches" | "differs", known: Set<string>) {
  return (["cause", "consequence"] as const).filter((ref) => summary[ref] === match && !known.has(FACT_BY_REF[ref]));
}

function completeSummary(open: Summary, said: Summary): Summary {
  return {
    present: true,
    cause: said.cause === "absent" ? open.cause : said.cause,
    consequence: said.consequence === "absent" ? open.consequence : said.consequence,
    value: said.value || open.value,
    // The period belongs to its figure, so a new figure never keeps the period of the old one.
    period: said.value || said.period !== "not-said" ? said.period : open.period,
  };
}

function affirmsSomething(summary: Summary) {
  return summary.cause !== "absent" || summary.consequence !== "absent" || summary.value !== 0 || summary.period !== "not-said";
}

// A message that states nothing ("Então é isso, certo?") neither judges the open summary nor takes its place.
function continueSummary(said: Summary, open?: Summary): Summary {
  if (!open) return said;
  return affirmsSomething(said) ? completeSummary(open, said) : { ...said, present: false };
}

// What the SDR states is not a question, except a figure thrown at a lead who has not told it yet.
function statesRef({ summary }: LevelTwoIntents, ref: DiagnosisFactRef, known: Set<string>) {
  return ref === "impact" ? summary.value !== 0 && known.has(FACT_BY_REF.impact) : summary[ref] !== "absent";
}

type OpenSummaryContext = { previousEvidence: AssessmentEvidence[]; openSummary?: Summary; message: string; impact: DiagnosisCase["impact"] };

// The provider often answers no figure for a message that only corrects it ("Desculpa, 4 horas por dia"), so the message is read here.
function withCorrectedFigure(intents: LevelTwoIntents, { openSummary, message, impact }: OpenSummaryContext): LevelTwoIntents {
  if (!openSummary || intents.summary.value) return intents;
  if (openSummary.value === impact.value && !differsInPeriod(openSummary, impact)) return intents;
  const { value, period } = figureIn(message, impact.value);
  return { ...intents, summary: { ...intents.summary, value, period: period === "not-said" ? intents.summary.period : period } };
}

// A wrong guess asks nothing and a right one asks for its fact. A summary left open by an earlier message takes the parts said now.
export function resolveDiagnosisIntents(classified: LevelTwoIntents, context: OpenSummaryContext): LevelTwoIntents {
  const intents = withCorrectedFigure(classified, context);
  const known = knownFacts(context.previousEvidence);
  const right = intents.summary.present ? [] : guessedRefs(intents, "matches", known);
  const asked = [...new Set([...intents.asked.filter((ref) => !statesRef(intents, ref, known)), ...right])];
  return { ...intents, asked, summary: asked.length ? intents.summary : continueSummary(intents.summary, context.openSummary) };
}

export function wrongGuesses(input: DiagnosisEvidenceInput): DiagnosisFactRef[] {
  return guessedRefs(input.diagnosisIntents, "differs", knownFacts(input.previousEvidence));
}

function differsInPeriod(summary: Summary, impact: DiagnosisCase["impact"]) {
  return summary.period !== "not-said" && summary.period !== impact.period;
}

function differingParts({ summary }: LevelTwoIntents, { impact }: DiagnosisCase): SummaryPart[] {
  return [
    ...(["cause", "consequence"] as const).filter((ref) => summary[ref] === "differs"),
    ...(summary.value !== 0 && summary.value !== impact.value ? ["impact" as const] : []),
    ...(differsInPeriod(summary, impact) ? ["period" as const] : []),
  ];
}

function missingParts({ summary }: LevelTwoIntents): SummaryPart[] {
  return [
    ...(["cause", "consequence"] as const).filter((ref) => summary[ref] === "absent"),
    ...(summary.value === 0 ? ["impact" as const] : []),
  ];
}

// Problems in precedence order: too early, wrong, incomplete.
function summaryProblems(input: DiagnosisEvidenceInput): SummaryOutcome[] {
  return [
    ...(allFactsKnown(input.previousEvidence) ? [] : ["early-summary" as const]),
    ...(differingParts(input.diagnosisIntents, input.scenario.diagnosis).length ? ["wrong-summary" as const] : []),
    ...(missingParts(input.diagnosisIntents).length ? ["incomplete-summary" as const] : []),
  ];
}

// A message that also asks a fact is a retake of an earlier answer, so only the wrong-summary notice can still apply.
export function summaryOutcome(input: DiagnosisEvidenceInput): SummaryOutcome | null {
  if (!input.diagnosisIntents.summary.present) return null;
  const problems = summaryProblems(input);
  const shown = input.diagnosisIntents.asked.length ? problems.filter((problem) => problem === "wrong-summary") : problems;
  if (shown.length) return shown[0];
  return problems.length ? null : "confirmed";
}

// The parts the current notice is about: the wrong ones come before the missing ones, like the notices themselves.
export function summaryParts(input: DiagnosisEvidenceInput): SummaryPart[] {
  const outcome = summaryOutcome(input);
  if (outcome === "wrong-summary") return differingParts(input.diagnosisIntents, input.scenario.diagnosis);
  return outcome === "incomplete-summary" ? missingParts(input.diagnosisIntents) : [];
}

export function openSummaryAfter(input: DiagnosisEvidenceInput): Summary | undefined {
  return summaryParts(input).length ? input.diagnosisIntents.summary : undefined;
}

// Facts the lead has not told yet, counting what it tells in the reply to this message.
function untoldParts({ previousEvidence, disclosedFactIds = [] }: DiagnosisEvidenceInput): SummaryPart[] {
  const told = new Set([...knownFacts(previousEvidence), ...disclosedFactIds]);
  return DIAGNOSIS_FACTS.filter((factId) => !told.has(factId)).map((factId) => REF_BY_FACT[factId]);
}

const NOTICES: Record<string, { parts: (input: DiagnosisEvidenceInput) => SummaryPart[]; text: (list: string) => string }> = {
  "early-offer": { parts: untoldParts, text: (list) => `Ainda é cedo para oferecer a solução. Descubra antes ${list}.` },
  "early-summary": { parts: untoldParts, text: (list) => `Ainda é cedo para resumir o problema. O lead ainda não contou ${list}.` },
  "wrong-summary": { parts: summaryParts, text: (list) => `Não combina com o que o lead disse: ${list}. Releia a resposta dele e escreva só a correção.` },
  "incomplete-summary": { parts: summaryParts, text: (list) => `Faltou no seu resumo: ${list}. Escreva ao lead só o que faltou.` },
};

// Names the parts the notice is about, never what the lead said about them; null keeps the fixed text of the code.
export function diagnosisNotice(code: string, input: DiagnosisEvidenceInput): string | null {
  const parts = NOTICES[code]?.parts(input) ?? [];
  return parts.length ? NOTICES[code].text(briefingList(parts.map((part) => SUMMARY_PART_LABELS[part]))) : null;
}

export function offersTooEarly(input: DiagnosisEvidenceInput): boolean {
  return input.diagnosisIntents.offersSolution && !allFactsKnown(input.previousEvidence);
}

function previousObservedIds(previousEvidence: AssessmentEvidence[]) {
  return new Set(previousEvidence.filter((item) => item.kind === "observed").map((item) => item.criterionId.replace(LEVEL_TWO_PREFIX, "")));
}

export function evaluateDiagnosisEvidence(input: DiagnosisEvidenceInput): IcpEvidenceResult {
  const intents = input.diagnosisIntents;
  const known = knownFacts(input.previousEvidence);
  const disclosed = new Set(input.disclosedFactIds ?? []);
  const newFacts = DIAGNOSIS_FACTS.filter((factId) => disclosed.has(factId) && !known.has(factId));
  const factsAfter = new Set([...known, ...newFacts]);
  const outcome = summaryOutcome(input);
  const violations = [
    ...(offersTooEarly(input) ? ["early-offer"] : []),
    ...(outcome && outcome !== "confirmed" ? [outcome] : []),
    ...(intents.respectful ? [] : ["confrontation"]),
  ];
  const reached = [
    ...DIAGNOSIS_FACTS.filter((factId) => factsAfter.has(factId)).map((factId) => CRITERION_BY_FACT[factId]),
    ...(outcome === "confirmed" && violations.length === 0 ? ["impact-confirmed"] : []),
  ];
  const seen = previousObservedIds(input.previousEvidence);
  const observed = reached.filter((id) => !seen.has(id));
  return {
    observed,
    factIds: observed.includes("impact-confirmed") ? [...newFacts, SUMMARY_FACT] : newFacts,
    requestedFactIds: requestedDiagnosisFactIds(intents.asked),
    violations,
    requiredCriteria: [...PEDAGOGY_RUBRICS[2].criteria],
  };
}

// The loss figure may appear as 1200 or 1.200, with zero cents (",00"), but never inside a longer number such as 120, 12,5 or 1.200,50.
function numberPattern(value: number) {
  const digits = String(value);
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, "\\.");
  return new RegExp(`(?<![\\d.,])(?:${digits}|${grouped})(?:,00(?!\\d)|(?![.,]?\\d))`);
}

const NUMBER_WORDS = ["", "(?:um|uma)", "(?:dois|duas)", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze",
  "treze", "(?:quatorze|catorze)", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const TENS_WORDS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];

// The lead sometimes opens the sentence with the figure in words ("Quarenta horas"). Only figures below 100 are read this way.
function spelledPattern(value: number): RegExp | null {
  if (value >= 100) return null;
  const unit = NUMBER_WORDS[value % 10];
  const words = value < NUMBER_WORDS.length ? NUMBER_WORDS[value] : [TENS_WORDS[Math.floor(value / 10)], unit].filter(Boolean).join(" e ");
  return new RegExp(`(?<!\\be )\\b${words}\\b(?! e (?:${NUMBER_WORDS.slice(1, 10).join("|")})\\b)`);
}

function statesFigure(value: number) {
  const digits = numberPattern(value);
  const spelled = spelledPattern(value);
  return (text: string) => digits.test(text) || Boolean(spelled?.test(normalizePedagogyText(text)));
}

const SMALLEST_FIGURE = DIAGNOSIS_IMPACT_RANGE.min;
const SPELLED_FIGURES = Array.from({ length: 100 - SMALLEST_FIGURE }, (_, index) => {
  const value = index + SMALLEST_FIGURE;
  return { value, pattern: spelledPattern(value)! };
});
const PERIOD_PATTERNS: Array<[DiagnosisPeriod, RegExp]> = [
  ["por dia", /(?:\b(?:por|ao|no|cada|todo) |\/ ?)dia\b|\bdiari|\btodos os dias\b/],
  ["por semana", /(?:\b(?:por|na|cada|toda) |\/ ?)(?:semana|sem)\b|\bsemana(?:l|is)|\btodas as semanas\b/],
  ["por mês", /(?:\b(?:por|ao|no|cada|todo) |\/ ?)mes\b|\bmensa(?:l|is)|\btodos os meses\b/],
];

function firstPeriod(text: string): DiagnosisPeriod | "not-said" {
  let first: { period: DiagnosisPeriod | "not-said"; index: number } = { period: "not-said", index: Infinity };
  for (const [period, pattern] of PERIOD_PATTERNS) {
    const index = pattern.exec(text)?.index ?? Infinity;
    if (index < first.index) first = { period, index };
  }
  return first.period;
}

function anyFigure(text: string): { value: number; index: number } | null {
  const digits = /\d[\d.]*/.exec(text);
  if (digits) return { value: Number(digits[0].replaceAll(".", "")), index: digits.index };
  const spelled = SPELLED_FIGURES.find(({ pattern }) => pattern.test(text));
  return spelled ? { value: spelled.value, index: 0 } : null;
}

// The case figure wins over any other number in the message, and the period is the one written after the figure ("não são 52 por mês, são 12 por semana").
function figureIn(message: string, expected: number): Pick<Summary, "value" | "period"> {
  const text = normalizePedagogyText(message);
  const right = numberPattern(expected).exec(text) ?? spelledPattern(expected)?.exec(text);
  const figure = right ? { value: expected, index: right.index } : anyFigure(text);
  const after = firstPeriod(text.slice(figure?.index ?? 0));
  return { value: figure?.value ?? 0, period: after === "not-said" ? firstPeriod(text) : after };
}

const MONEY_UNIT = /\brea(?:l|is)\b|r\$/i;
const TRAILING_PERIOD = /\s*\bpor (?:dia|semana|m[eê]s)$/i;

// The AI ignores the limit now and then. The figure is drawn from the upper half, so capped cases do not all share one number.
export function realisticImpact(impact: DiagnosisCase["impact"]): DiagnosisCase["impact"] {
  const unit = impact.unit.replace(TRAILING_PERIOD, "") || impact.unit;
  const limit = DIAGNOSIS_COUNT_LIMITS[impact.period];
  if (MONEY_UNIT.test(unit) || impact.value <= limit) return { ...impact, unit };
  return { ...impact, unit, value: Math.ceil(limit / 2) + impact.value % Math.floor(limit / 2) };
}

// Function words never count as a fact, so a reply cannot be credited for "como" or "para" alone.
const FUNCTION_WORDS = new Set(["para", "como", "quando", "porque", "isso", "pelo", "pela", "esta", "mais", "muito", "todo", "toda",
  "cada", "entre", "sobre", "depois", "antes", "ainda", "nosso", "nossa", "minha", "meus"]);
const STEM_LENGTH = 4;
const QUOTE_MAX_LENGTH = 240;
const SENTENCE_BREAK = /(?<=[.!?\p{Extended_Pictographic}\uFE0F])\s+|\n+/u;

function wordsOf(text: string): string[] {
  return normalizePedagogyText(text).match(/[a-z]+/g) ?? [];
}

function stemOf(word: string): string {
  return word.slice(0, STEM_LENGTH);
}

function contentStems(text: string): Set<string> {
  return new Set(wordsOf(text).filter((word) => word.length >= STEM_LENGTH && !FUNCTION_WORDS.has(word)).map(stemOf));
}

// Words that the symptom already names do not prove the cause or the consequence, unless nothing else is left.
function factStems(fact: string, symptom: string): Set<string> {
  const stems = contentStems(fact);
  const symptomStems = contentStems(symptom);
  const distinctive = [...stems].filter((stem) => !symptomStems.has(stem));
  return distinctive.length ? new Set(distinctive) : stems;
}

function countHits(factStems: Set<string>, textStems: Set<string>): number {
  let hits = 0;
  for (const stem of factStems) if (textStems.has(stem)) hits += 1;
  return hits;
}

// Two or fewer main words must all appear; with more, half of them (rounded up) is enough.
function neededHits(total: number): number {
  return total <= 2 ? total : Math.ceil(total / 2);
}

function citation(sentence: string): string {
  return sentence.trim().slice(0, QUOTE_MAX_LENGTH);
}

function toldLoss(value: number, leadReplyText: string): string | null {
  const sentence = leadReplyText.split(SENTENCE_BREAK).find(statesFigure(value));
  return sentence === undefined ? null : citation(sentence);
}

// Known limit: the rule counts main words, so it cannot read negation or doubt ("Não sei se são os computadores antigos ou o sistema novo" counts).
// Accepted because the lead is told to state the released fact, and the real replies checked so far matched it.
function toldByWords(fact: string, symptom: string, leadReplyText: string, replyStems: Set<string>): string | null {
  const stems = factStems(fact, symptom);
  if (!stems.size || countHits(stems, replyStems) < neededHits(stems.size)) return null;
  let best = "";
  let bestHits = -1;
  for (const sentence of leadReplyText.split(SENTENCE_BREAK)) {
    const hits = countHits(stems, new Set(wordsOf(sentence).map(stemOf)));
    if (hits > bestHits) {
      best = sentence;
      bestHits = hits;
    }
  }
  return citation(best);
}

type ClassifiedIntents = LevelTwoIntents & { summary: Summary & { causeQuote: string; consequenceQuote: string } };

// Words that only surround the figure, as in "isso custa 45 horas por semana" or "vocês perdem 45 horas de trabalho".
const FIGURE_STEMS = ["cust", "perd", "gast", "leva", "toma", "voce", "quas", "cerc", "hora", "minu", "dias", "sema", "reai", "trab"];

function statesOnlyFigure(quote: string, value: number, unit: string) {
  if (value === 0) return false;
  const text = normalizePedagogyText(quote);
  const figure = numberPattern(value).exec(text) ?? spelledPattern(value)?.exec(text);
  if (!figure) return false;
  const around = contentStems(`${text.slice(0, figure.index)} ${text.slice(figure.index + figure[0].length)}`);
  const surrounding = new Set([...FIGURE_STEMS, ...contentStems(unit)]);
  return [...around].every((stem) => surrounding.has(stem));
}

// The model sometimes copies the consequence as the cause, so each snippet is checked against both facts by its words.
function factsInQuote(quote: string, diagnosis: DiagnosisCase) {
  const stems = new Set(wordsOf(quote).map(stemOf));
  return (["cause", "consequence"] as const).filter((ref) => toldByWords(diagnosis[ref], diagnosis.symptom, quote, stems) !== null);
}

function repeatsSymptom(quote: string, symptom: string) {
  const symptomStems = contentStems(symptom);
  return [...contentStems(quote)].every((stem) => symptomStems.has(stem));
}

// The comparison only counts for something the SDR wrote: the lead's own complaint is not a cause, and the loss figure alone is not a consequence.
export function readLevelTwoIntents({ summary, ...intents }: ClassifiedIntents, diagnosis: DiagnosisCase): LevelTwoIntents {
  const { causeQuote, consequenceQuote, ...read } = summary;
  const quotes = { cause: causeQuote, consequence: statesOnlyFigure(consequenceQuote, read.value, diagnosis.impact.unit) ? "" : consequenceQuote };
  const written = (["cause", "consequence"] as const).filter((ref) => quotes[ref].trim());
  const right = new Set<DiagnosisFactRef>();
  const wrong = new Set<DiagnosisFactRef>();
  for (const ref of written) {
    const facts = factsInQuote(quotes[ref], diagnosis);
    if (read[ref] === "matches") facts.push(ref);
    if (!facts.length && read[ref] === "differs" && !repeatsSymptom(quotes[ref], diagnosis.symptom)) wrong.add(ref);
    for (const fact of facts) right.add(fact);
  }
  const verdict = (ref: DiagnosisFactRef): SummaryMatch => right.has(ref) ? "matches" : wrong.has(ref) ? "differs" : "absent";
  return { ...intents, summary: { ...read, cause: verdict("cause"), consequence: verdict("consequence") } };
}

// The server decides which asked facts the reply tells, so the AI never has to report it.
export function toldDiagnosisFacts(input: {
  diagnosis: DiagnosisCase;
  asked: DiagnosisFactRef[];
  leadReplyText: string;
}): Array<{ factId: string; quote: string }> {
  const replyStems = new Set(wordsOf(input.leadReplyText).map(stemOf));
  const { diagnosis, leadReplyText } = input;
  return [...new Set(input.asked)].flatMap((ref) => {
    const quote = ref === "impact"
      ? toldLoss(diagnosis.impact.value, leadReplyText)
      : toldByWords(diagnosis[ref], diagnosis.symptom, leadReplyText, replyStems);
    return quote === null ? [] : [{ factId: FACT_BY_REF[ref], quote }];
  });
}

// The case fields usually end with a mark that the opening replaces or extends, so the final mark is ignored on both sides.
function comparableText(text: string) {
  return normalizePedagogyText(text).replace(/[.!?;:,\s]+$/, "");
}

// The opening shows only the symptom: the cause, the consequence and the loss figure stay hidden until asked.
// A cause or consequence without a main word can never be credited, so its case is refused here and the next provider is tried.
export function openingKeepsCaseHidden(diagnosis: DiagnosisCase, text: string): boolean {
  const texts = [diagnosis.symptom, diagnosis.cause, diagnosis.consequence].map(comparableText);
  if (new Set(texts).size < texts.length) return false;
  if (!contentStems(diagnosis.cause).size || !contentStems(diagnosis.consequence).size) return false;
  const opening = normalizePedagogyText(text);
  if (opening.includes(comparableText(diagnosis.cause)) || opening.includes(comparableText(diagnosis.consequence))) return false;
  // Below ten, a figure in words is too common ("faz três semanas") to say that the opening told the loss.
  return !(diagnosis.impact.value < 10 ? numberPattern(diagnosis.impact.value).test(text) : statesFigure(diagnosis.impact.value)(text));
}

export function revealedDiagnosisFacts(diagnosis: DiagnosisCase, revealedFactIds: string[]): Partial<Pick<DiagnosisCase, DiagnosisFactRef>> {
  const revealed = new Set(revealedFactIds);
  return {
    ...(revealed.has("pain-cause") ? { cause: diagnosis.cause } : {}),
    ...(revealed.has("pain-consequence") ? { consequence: diagnosis.consequence } : {}),
    ...(revealed.has("pain-impact") ? { impact: diagnosis.impact } : {}),
  };
}
