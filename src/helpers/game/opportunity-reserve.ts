import { LEAD_ASKS_BACK, SALE_IS_CONVINCED, SALE_RESERVE_ANSWERS, SALE_RESERVE_LINES } from "@/constants/pedagogy";
import { spokenPain } from "@/helpers/ai/opportunity-prompts";
import { requestedIcpFactIds, saleAnswerKind } from "./icp-evidence";
import { COMMON_STEMS, includesText, requestedStages, sharedStems, stemsOf } from "./lead-case";
import { deciderLine } from "./lead-line";
import { startsUpper } from "./level-two-progress";
import { conditionKind } from "./negotiation-case";
import { figuresOf } from "./negotiation-turn";
import { pick, stableHash } from "./personas";
import { normalizeText, redFlagKind } from "./red-flags";
import { asksAboutProblem, asksOwnOrResale, asksPurchase, asksWhoBuys, clausesOf, isCourtesy, mayAskPurchase, questionsOf, sentencesOf } from "./seller-question";
import { readAmounts, sameAmount } from "./written-amounts";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { DiSCProfile, SimulationHistoryMessage } from "@/types/domain";
import type {
  DiagnosisProgress, IcpCriterionRef, IcpScenarioFacts, LeadCase, LeadClue, NegotiationCase, NegotiationDecision, NegotiationProgress, NegotiationReading, OfferCondition, PedagogyScenario, ToldClue,
} from "@/types/pedagogy";

// What a sale does when every model fails: the words of the message say what it asks, and the lead says the lines of the case.
export const NO_AI_MODEL = "deterministic-fallback";
export const NO_AI_USAGE: AiAttemptUsage = { attemptId: "", model: NO_AI_MODEL, promptTokens: 0, completionTokens: 0, estimatedCostUsd: null, durationMs: 0, ttfbMs: null };

type NumberKind = keyof NonNullable<IcpScenarioFacts["answers"]>;
type FlagKind = NumberKind | "resale";
const FLAG_KINDS: readonly FlagKind[] = ["resale", "budget", "delivery"];
const flagKind = (flag: string): FlagKind | "other" => saleAnswerKind(flag) ?? (redFlagKind(flag) === "resale" ? "resale" : "other");
// "Quantas pessoas trabalham na empresa?" does not ask who is buying, and "o pessoal" is a group of people.
const ABOUT_SEGMENT = /\b(?:para|pra) (?:a |uma )?(?:sua )?empresa\b|\bempresa ou\b|\bou (?:da |a )?empresa\b|(?<!\b(?:o|do|no|pro|seu) )\bpessoal\b|\bpessoa (?:fisica|juridica)\b|\bcnpj\b|\b(?:para|pra) quem\b|\bquem vai usar\b|\b(?:para|pra) (?:voce|vc) mesm/;
const HOW_MANY = /\bquant[oa]s\b|\btamanho\b|\bnumero de\b/;
const PEOPLE = /\b(?:pessoas|funcionari\w+|colaborador\w+|usuari\w+|equipe|time)\b/;
const ABOUT_RESALE = /\brevend\w*|\batacado\b|\bdistribuidor\w*|\buso proprio\b|\bconsumidor final\b/;
const ABOUT_DECIDER = /\bquem (?:mais )?(?:decide|aprova|autoriza)\b|\bdecis(?:ao|or)\b/;

const asksAboutKind = (kind: FlagKind, message: string, text: string) => (kind === "resale" ? ABOUT_RESALE.test(text) : mayAskPurchase(message, kind));

function asksAboutFlag(flag: string, message: string, text: string): boolean {
  const kind = flagKind(flag);
  if (kind !== "other") return asksAboutKind(kind, message, text);
  // One word in common is chance: "O que você quer treinar?" does not ask about training only at dawn.
  const own = new Set(stemsOf(flag).filter((stem) => !COMMON_STEMS.has(stem)));
  return own.size > 0 && sharedStems(flag, new Set(stemsOf(text)), COMMON_STEMS) > own.size / 2;
}

const flagRefs = ({ criteria }: IcpScenarioFacts, asks: (flag: string) => boolean): IcpCriterionRef[] =>
  criteria.redFlags.flatMap((flag, index) => (asks(flag) ? [`redFlag:${index}` as const] : []));

// What the AI may have read wrong: it took "orçamento por máquina" for the size of the team. Only the questions that can mean nothing else.
export function criteriaInWords(message: string, icp: IcpScenarioFacts): IcpCriterionRef[] {
  const asked = (flag: string) => { const kind = flagKind(flag); return kind === "resale" ? asksOwnOrResale(message) : kind !== "other" && asksPurchase(message, kind); };
  return [...(asksWhoBuys(message) ? ["segment" as const] : []), ...flagRefs(icp, asked)];
}

// Every criterion a question seems to name, for when no AI has read it.
function namedCriteria(message: string, icp: IcpScenarioFacts): IcpCriterionRef[] {
  const text = questionsOf(message).join(" ");
  const { size } = icp.criteria;
  const people = size !== null && (PEOPLE.test(text) || sharedStems(size.label, new Set(stemsOf(text)), COMMON_STEMS) > 0);
  return [
    ...(ABOUT_SEGMENT.test(text) ? ["segment" as const] : []),
    ...(people && HOW_MANY.test(text) ? ["size" as const] : []),
    ...flagRefs(icp, (flag) => asksAboutFlag(flag, message, text)),
  ];
}

const withValue = (line: string, value: string) => line.replace("{valor}", () => value);

// One answer for every criterion of the same kind, so two of them never contradict each other. A criterion whose limit cannot be read has no
// number in the case, and the lead only says whether it applies.
function kindAnswer(kind: FlagKind, { criteria, failing, answers }: IcpScenarioFacts): string {
  const number = kind === "resale" ? undefined : answers?.[kind];
  if (kind !== "resale" && number) return withValue(SALE_RESERVE_ANSWERS[kind].number, number);
  const applies = criteria.redFlags.some((flag, index) => failing === `redFlag:${index}` && flagKind(flag) === kind);
  return SALE_RESERVE_ANSWERS[kind][applies ? "applies" : "clear"];
}

function criterionAnswer(ref: IcpCriterionRef, icp: IcpScenarioFacts): string {
  if (ref === "segment") return SALE_RESERVE_ANSWERS.segment[icp.segment];
  if (ref === "size") return withValue(SALE_RESERVE_ANSWERS.size, `${icp.size} ${icp.criteria.size?.label ?? ""}`.trim());
  const kind = flagKind(icp.criteria.redFlags[Number(ref.slice("redFlag:".length))]);
  return kind === "other" ? SALE_RESERVE_ANSWERS.other[icp.failing === ref ? "applies" : "clear"] : kindAnswer(kind, icp);
}

// What the lead tells about the purchase that is no criterion of the company, and the problem, which has its own moment.
function otherAnswers(message: string, { icp, sale, leadCase }: PedagogyScenario & { icp: IcpScenarioFacts }): string[] {
  const text = questionsOf(message).join(" ");
  const purchase = FLAG_KINDS.filter((kind) => asksAboutKind(kind, message, text)).map((kind) => kindAnswer(kind, icp));
  if (sale && ABOUT_DECIDER.test(text)) purchase.push(deciderLine(sale.facts.decider));
  if (purchase.length) return purchase;
  return leadCase && asksAboutProblem(message) ? [`${startsUpper(spokenPain(leadCase.complaint))}.`] : [];
}

type ProfileAnswer = { asked: IcpCriterionRef[]; disclosures: Array<{ factId: string; quote: string }>; leadReplyText: string };

// `asked` is what the AI read, when it did: then the lead answers that and nothing else. Null means that no word of the message is known.
export function reserveProfileTurn({ message, scenario, asked = [] }: { message: string; scenario: PedagogyScenario; asked?: IcpCriterionRef[] }): ProfileAnswer | null {
  const { icp } = scenario;
  if (!icp) return null;
  const refs = (asked.length ? asked : namedCriteria(message, icp)).filter((ref) => requestedIcpFactIds(icp, [ref]).length > 0);
  const disclosures = refs.map((ref) => ({ factId: requestedIcpFactIds(icp, [ref])[0], quote: criterionAnswer(ref, icp) }));
  const lines = new Set([...disclosures.map(({ quote }) => quote), ...(asked.length && disclosures.length ? [] : otherAnswers(message, { ...scenario, icp }))]);
  return lines.size ? { asked: refs, disclosures, leadReplyText: [...lines].join(" ") } : null;
}

// "Não tenho pressa" answers a criterion about the date and denies the six days the lead complains about later: when the case has the number
// of a criterion, the answer says it.
export function missesNumber(reply: string, factId: string, { criteria, answers }: IcpScenarioFacts): boolean {
  const flag = criteria.redFlags[Number(/^red-flag:(\d+)$/.exec(factId)?.[1])];
  const kind = flag ? saleAnswerKind(flag) : null;
  const number = kind && answers?.[kind];
  if (!number) return false;
  const said = readAmounts(reply);
  return !readAmounts(number).some((own) => said.some((amount) => sameAmount(own, amount)));
}

const ASKED_AGAIN: ReadonlySet<string> = new Set(Object.values(SALE_RESERVE_LINES).map(({ askAgain }) => askAgain));

// A question the lead asked to hear again was the server's failure, not the seller's, so it does not count. The recorded reply tells it apart.
export function countedMessages(history: SimulationHistoryMessage[]): SimulationHistoryMessage[] {
  const isAskedAgain = (message?: SimulationHistoryMessage) => message?.role === "assistant" && ASKED_AGAIN.has(message.content);
  return history.filter((message, index) => !isAskedAgain(message) && !(message.role === "user" && isAskedAgain(history[index + 1])));
}

const missingClues = (told: ReadonlySet<string>, { clues }: LeadCase) => clues.filter(({ id, decisive }) => decisive && !told.has(id));

// The facts a question clearly asks for and the lead has not told yet.
export function owedClues({ message, told, leadCase }: { message: string; told: ReadonlySet<string>; leadCase: LeadCase }): LeadClue[] {
  const stages = requestedStages(message, leadCase.clues, told);
  return missingClues(told, leadCase).filter(({ stage }) => stages.has(stage));
}

export const writtenClues = (clues: LeadClue[]): { leadReplyText: string; toldClues: ToldClue[] } =>
  ({ leadReplyText: clues.map(({ fact }) => fact).join(" "), toldClues: clues.map(({ id, fact }) => ({ clueId: id, quote: fact })) });

// The facts the question is about, or the next one missing when it is too wide to tell. None when it asks nothing about the lead.
type ProblemQuestion = { message: string; progress: DiagnosisProgress; leadCase: LeadCase };
export function reserveProblemClues({ message, progress, leadCase }: ProblemQuestion): LeadClue[] {
  const told = new Set(progress.toldClues.map(({ clueId }) => clueId));
  const owed = owedClues({ message, told, leadCase });
  if (!owed.length && (!questionsOf(message).length || isCourtesy(message))) return [];
  return owed.length ? owed : missingClues(told, leadCase).slice(0, 1);
}

const WELCOMES = /^(?:justo|normal|claro|tranquilo|poxa|puxa|nossa)\b|\bentend(?:o|i)\b|\bcompreendo\b|\bimagino\b|\bfaz (?:todo )?sentido\b|\beu tambem\b|\btem razao\b|\bparece muito\b/;
const REFUSES = /\bnao (?:entend|compreend|imagin|faz sentido)|^claro que nao\b/;
// Asking to close the deal is not asking about the objection.
const PUSHES = /\b(?:vamos|podemos|bora|posso)\b.*\b(?:fech|segu|mand|envi|contrat)\w*|^(?:fechad[oa]|combinado|topa|aceita|pode ser|tudo (?:bem|certo)|ok|certo|beleza)\b/;
// A condition is offered with a verb of who offers, or with its own number. "Comprar sem garantia dá medo" and "não posso parcelar" name one.
const NEGATED = /\b(?:nao|nem|ninguem|nenhum\w*|sem(?! juros))\b/;
const OFFERS = /\b(?:tem|temos|tenho|dou|damos|der|dar|ofere\w+|consig\w+|conseguimos|garanto|garantimos|posso|podemos|faco|fazemos|parcel(?:o|amos)|divid(?:o|imos)|entreg(?:o|amos)|inclu\w+|cobre|libero|vem com|ganha|leva)\b/;
const OFFERS_ASKING = /\b(?:se eu|ofere\w+|consigo|conseguimos|garanto|te dou|temos)\b/;

// By the kind of condition first, and then by the number. With no number, "a garantia" may be any condition of that kind; with a wrong one,
// the rules of the offer tell the seller which number the company does not have.
function conditionsIn(clause: string, conditions: OfferCondition[]): OfferCondition[] {
  const kind = conditionKind(clause);
  const said = new Set(stemsOf(clause));
  const sameKind = kind === "other" ? [] : conditions.filter(({ text }) => conditionKind(text) === kind);
  const about = sameKind.length ? sameKind : conditions.filter(({ text }) => sharedStems(text, said, COMMON_STEMS) > 1);
  const figures = figuresOf(clause);
  const fitting = about.filter(({ text }) => { const own = new Set(figuresOf(text).map(({ amount }) => amount)); return figures.every(({ amount }) => own.has(amount)); });
  return fitting.length ? fitting : about.slice(0, 1);
}

function offeredIn(sentence: string, conditions: OfferCondition[]): NegotiationReading["offered"] {
  return clausesOf(sentence).flatMap((clause) => {
    const text = normalizeText(clause);
    const hasNumber = figuresOf(clause).length > 0;
    // "A garantia é importante para você?" asks about it; "e se eu te der garantia?" offers it. "Entendo a preocupação com as 48 horas" does not.
    const offers = sentence.endsWith("?") ? OFFERS_ASKING.test(text) || hasNumber : OFFERS.test(text) || (hasNumber && !WELCOMES.test(text));
    if (!offers || NEGATED.test(text)) return [];
    return conditionsIn(clause, conditions).map(({ id }) => ({ conditionId: id, quote: clause }));
  });
}

// The same reading the judge makes. Words do not tell an insult from a joke, nor a discount from a refusal, so no grave mistake is read here.
export function reserveOfferReading(message: string, { conditions }: Pick<NegotiationCase, "conditions">): NegotiationReading {
  const sentences = sentencesOf(message).map((quote) => ({ quote, text: normalizeText(quote), offered: offeredIn(quote, conditions) }));
  const acknowledged = sentences.find(({ text }) => WELCOMES.test(text) && !REFUSES.test(text))?.quote ?? "";
  const askedQuote = sentences.find(({ text, offered }) => text.endsWith("?") && !offered.length && !PUSHES.test(text))?.quote ?? "";
  return {
    acknowledged, askedQuote, asked: askedQuote ? "on-target" : "none", offered: sentences.flatMap(({ offered }) => offered),
    discount: "", confrontation: "", promised: "",
  };
}

// The lines the case has for what was decided. `said` are the ones the lead has already said in the offer, and `attempt` draws the last one.
export function reserveOfferReply(input: { decision: NegotiationDecision; progress: NegotiationProgress; negotiation: NegotiationCase; disc: DiSCProfile; said: string[]; attempt: string }): { leadReplyText: string; toldQuote: string | null } {
  const { decision, progress, negotiation, disc, said } = input;
  if (decision.release) return { leadReplyText: negotiation[decision.release], toldQuote: negotiation[decision.release] };
  if (decision.outcome === "won") {
    // The goodbye comes right after this line, and must not say the same thing.
    const lines = SALE_IS_CONVINCED[disc].filter((line) => !includesText(negotiation.closing.won, line));
    return { leadReplyText: pick(lines, stableHash(`${input.attempt}:convinced`)), toldQuote: null };
  }
  const { doubts } = SALE_RESERVE_LINES[disc];
  const lines = progress.told.reason ? [LEAD_ASKS_BACK[disc], ...doubts] : doubts;
  const spoken = new Set(said);
  return { leadReplyText: lines.find((line) => !spoken.has(line)) ?? lines.find((line) => line !== said.at(-1)) ?? lines[0], toldQuote: null };
}
