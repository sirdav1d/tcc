import type { ObjectionTopic } from "@/constants/negotiation-ideas";
import { DIRECT_KINDS, HIDDEN_KINDS, STORY_BRIDGES, type ConditionKind, type NegotiationStory } from "@/constants/negotiation-stories";
import {
  COMPANY_STORIES, DATED_STORY, DEADLINE_OVER_DELIVERY, DECIDES_ALONE, FICTIONAL_CONDITIONS, NEAR_DELIVERY_DAYS, ONGOING_PROBLEM_STORY, PAST_DELAY_STORY, PRICE_OVER_BUDGET, PROBLEM_FACTS, SALE_PROBLEM_CLOSING, SHARED_DECIDERS, USUAL_DELIVERY_DAYS,
} from "@/constants/opportunity-stories";
import { BUDGET_LIMIT_RATIOS, DIAGNOSIS_STAGES, STAGE_QUESTIONS } from "@/constants/pedagogy";
import { RESERVE_OFFER_PRICE } from "@/constants/reserve-cases";
import { saleAnswerKind } from "./icp-evidence";
import { sharedStems, stemsOf } from "./lead-case";
import { lowerInitial } from "./level-one-progress";
import { startsUpper } from "./level-two-progress";
import { caseIdeas, conditionKind, drawConditions, drawOfferPrice, objectionTopic, type DrawnConditions } from "./negotiation-case";
import { figuresOf } from "./negotiation-turn";
import { pick, stableHash } from "./personas";
import { normalizeText } from "./red-flags";
import { buildIcpFacts, drawLeadMismatch, drawPainPoint } from "./scenarios";
import type { TenantConfig, UserJourney } from "@/types/domain";
import type { DiagnosisStage, IcpScenarioFacts, LeadCase, PedagogyScenario, SaleFacts, SaleSkeleton, SaleVoice } from "@/types/pedagogy";
import type { ArenaPhase } from "@/types/simulation";

type KnownKind = Exclude<ConditionKind, "other">;
// The attempt keeps only these fields of the company, and a match opened before the conditions existed has none.
type SaleCompany = Pick<TenantConfig, "market" | "productPainPoints" | "commonObjections" | "averageTicket" | "icpCriteria"> & Partial<Pick<TenantConfig, "offerConditions">>;
type SaleInput = { seed: string; levelId: 4 | 5; phase: ArenaPhase; journey: UserJourney; tenantConfig: SaleCompany };
type DrawnStory = Omit<DrawnConditions, "story"> & { kind: KnownKind; story: NegotiationStory };

// A pair with no story, or whose story the numbers of the case would deny, does not make one conversation. A discount is about money that
// almost was enough, and only in a price objection the offer is over the budget.
function asOneStory(drawn: DrawnConditions | null, topic: ObjectionTopic): DrawnStory | null {
  if (!drawn?.story) return null;
  const kind = conditionKind(drawn.conditions.find(({ id }) => id === drawn.preferredId)!.text);
  const answers = new Set([...DIRECT_KINDS[topic], ...HIDDEN_KINDS[topic]]);
  if (kind === "other" || !answers.has(kind) || (kind === "discount" && topic !== "price")) return null;
  return { ...drawn, kind, story: drawn.story };
}

// The first condition of the company, from the one of this win on, that tells one story with the objection. A company registers at most
// eight of them, and the first draw is almost always enough.
function drawStory(input: Parameters<typeof drawConditions>[0], topic: ObjectionTopic): DrawnStory & { fictional: boolean } {
  const { journey, registered } = input;
  for (let turn = 0; turn < registered.length; turn += 1) {
    const drawn = asOneStory(drawConditions({ ...input, journey: { ...journey, consecutiveSimulationWins: journey.consecutiveSimulationWins + turn } }), topic);
    if (drawn) return { ...drawn, fictional: false };
  }
  return { ...asOneStory(drawConditions({ ...input, registered: [...FICTIONAL_CONDITIONS] }), topic)!, fictional: true };
}

type Range = { low: number; high: number };
type AnswerKind = keyof NonNullable<IcpScenarioFacts["answers"]>;

// 1.05 times 1,600 is a hair over 1,680, which must still count as inside the range.
const ROUNDING = 1e-9;

// The roundest value of the range, as people say a number.
function roundBetween({ low, high }: Range, steps: readonly number[], hash: number): number {
  for (const step of steps) {
    const first = Math.ceil(low / step - ROUNDING);
    const count = Math.floor(high / step + ROUNDING) - first + 1;
    if (count > 0) return Number(((first + (Math.abs(hash) % count)) * step).toFixed(2));
  }
  return Math.max(1, Math.floor(high));
}

function roundMoney(range: Range, hash: number): number {
  const step = 10 ** (Math.floor(Math.log10(range.high)) - 1);
  return roundBetween(range, [step, step / 2, step / 10, step / 20], hash);
}

function roundDays({ low, high }: Range, hash: number): number {
  if (high < 2) return roundBetween({ low: low * 24, high: high * 24 }, [12, 1], hash) / 24;
  return roundBetween({ low, high }, high < 10 ? [1] : [5, 1], hash);
}

function daysIn(text: string): number | null {
  const inDays = text.replace(/(\d+) semanas?/gi, (_, weeks) => `${Number(weeks) * 7} dias`);
  const days = figuresOf(inDays).flatMap(({ amount, span }) => (span === "hora" ? amount / 24 : []));
  return Math.max(...days, 0) || null;
}

// Money has a sign or a unit, or is a bare number that limits the budget: "20%", "12 vezes", "em até 12" and "2 mil unidades" are about something else.
const WITH_UNIT = /r\$ ?\d[\d.,]*(?: mil\b)?|\S+ reais\b|(?:\S+ )?mil\b(?= reais| por | no | na |[,.;)]|$)/;
const BARE = /(?<=(?<!\bem )\b(?:abaixo|acima|menor|maior|inferior|superior|menos|mais|ate|minimo|maximo|orcamento|verba|budget|investimento)(?: do)?(?: (?:que|de|dos?|ao?s?))? )\d+(?:[.,]\d+)*(?=[/;)]|[.,](?!\d)| (?:por|para|no|na|em|ao)\b|$)/;
const MONEY = new RegExp(`${WITH_UNIT.source}|${BARE.source}`, "g");
const inMoney = (text: string) => figuresOf(text).flatMap(({ amount, span }) => (span ? [] : amount));

function moneyIn(text: string): number | null {
  const written = normalizeText(text).replace(/(\d)[.,](\d{1,2}) ?(?:k|mil)\b/g, "$1,$2 mil").replace(/(\d) ?k\b/g, "$1 mil");
  const amounts = (written.match(MONEY) ?? []).flatMap((said) => { const read = inMoney(said); return !read.length && said.endsWith("mil") ? 1_000 : read; });
  return Math.max(...amounts, 0) || null;
}

const LIMIT_READERS: Readonly<Record<AnswerKind, (text: string) => number | null>> = { budget: moneyIn, delivery: daysIn };
// The number belongs to another subject, or is longer than what the readers take: "1 milhão", "mil e quinhentos".
const NOT_A_LIMIT = /\bdescont|\bpagament|\bparcel|\bcontrat|\bgaranti|\bmilh|\bmil e\b/;
const limitIn = (flag: string, kind: AnswerKind) => (NOT_A_LIMIT.test(normalizeText(flag)) ? null : LIMIT_READERS[kind](flag));

const NUMBER = /\d|\b(?:dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezess\w+|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|(?:duz|trez|quatroc|quinh|seisc|setec|oitoc|novec)ent[oa]s|mil|milh\w+|dezenas?|duzias?|centenas?|uma? (?:hora|dia|semana|quinzena|mes|ano|salario))\b/;

// A wrong number denies the criterion. When its text has one the server cannot read, or has none and is true of this lead, the lead answers
// from the criterion itself. A text with no number that is not true of the lead denies nothing.
const numberIsSafe = ({ criteria, failing }: IcpScenarioFacts, kind: AnswerKind) => criteria.redFlags.every((flag, index) =>
  saleAnswerKind(flag) !== kind || limitIn(flag, kind) !== null || (failing !== `redFlag:${index}` && !NUMBER.test(normalizeText(flag))));
const CITES: Readonly<Record<AnswerKind, (text: string) => boolean>> = {
  budget: (text) => moneyIn(text) !== null || /\bmilh/.test(text),
  delivery: (text) => NUMBER.test(text) && /\d ?h(?:s|rs?)?\b|\b(?:horas?|dias?|semanas?|mes|meses)\b/.test(text),
};
// A red flag about another subject, like the revenue, makes the lead speak of an amount or of a time that is not the one of the purchase.
export const citesAnother = ({ criteria }: IcpScenarioFacts, kind: AnswerKind) => criteria.redFlags.some((flag) => saleAnswerKind(flag) !== kind && CITES[kind](normalizeText(flag)));
const UPPER_LIMIT = /\b(?:acima|mais de|maior|superior)\b/;

// What the lead can answer without denying the red flags. The one it fails must show in the answer, and wins over the rest of the case: that
// match ends before the offer.
function answerRange({ criteria, failing }: IcpScenarioFacts, kind: AnswerKind): Range & { fails: boolean } {
  let low = 0;
  let high = Infinity;
  for (const [index, flag] of criteria.redFlags.entries()) {
    if (saleAnswerKind(flag) !== kind) continue;
    const limit = limitIn(flag, kind);
    if (limit === null) continue;
    const present = failing === `redFlag:${index}`;
    const under = UPPER_LIMIT.test(normalizeText(flag)) !== present;
    const [from, to] = BUDGET_LIMIT_RATIOS[under ? "present" : "absent"];
    if (present) return { low: limit * from, high: limit * to, fails: true };
    if (under) high = Math.min(high, limit * to);
    else low = Math.max(low, limit * from);
  }
  return { low, high, fails: false };
}

type NumbersInput = { seed: string; icp: IcpScenarioFacts; topic: ObjectionTopic; delivery: string | undefined };

// A discount solves the case only when it covers what is missing, so the gap fits the smallest percentage it names.
function discountedPrice(budget: number, answer: string, hash: number): number {
  const percents = [...answer.matchAll(/(\d+(?:[.,]\d+)?) ?(?:%|por cento)/gi)].map(([, percent]) => Number(percent.replace(",", ".")));
  const [usual, widest] = PRICE_OVER_BUDGET.discount;
  const to = Math.min(widest, 1 / (1 - Math.min(...percents, 99) / 100));
  return roundMoney({ low: budget * (to < usual ? (1 + to) / 2 : usual), high: budget * to }, hash);
}

// The price moves only when the budget it asks for would be a red flag.
function matchBudget({ seed, icp, topic }: NumbersInput, drawnPrice: number): { price: number; budget: number } {
  const hash = stableHash(`${seed}:budget`);
  const answer = answerRange(icp, "budget");
  if (answer.fails) return { price: drawnPrice, budget: roundMoney(answer, hash) };
  const [from, to] = PRICE_OVER_BUDGET[topic === "price" ? "objection" : "fits"];
  const least = answer.low * to;
  const most = answer.high * from;
  let price = drawnPrice;
  if (price < least) price = roundMoney({ low: least, high: least * 1.3 }, hash);
  else if (price > most) price = roundMoney({ low: most * 0.7, high: most }, hash);
  return { price, budget: roundMoney({ low: price / to, high: price / from }, hash) };
}

// Who complains about the delivery needs it sooner than the offer says, so there the offer always has one. Any other lead can wait for it.
// `urgent` is a lead with a near date that the registered delivery meets.
function matchDeadline({ seed, icp, topic, delivery: drawnDelivery }: NumbersInput): { delivery: string | undefined; deadlineDays: number; urgent: boolean } {
  const hash = stableHash(`${seed}:deadline`);
  const late = topic === "delivery";
  const delivery = drawnDelivery ?? (late ? `em até ${USUAL_DELIVERY_DAYS} dias úteis` : undefined);
  const offered = daysIn(delivery ?? "") ?? USUAL_DELIVERY_DAYS;
  const answer = answerRange(icp, "delivery");
  if (answer.fails) return { delivery, deadlineDays: roundDays(answer, hash), urgent: late };
  const [from, to] = DEADLINE_OVER_DELIVERY[late ? "late" : "onTime"];
  if (!late) {
    const low = Math.max(offered * from, answer.low);
    return { delivery, deadlineDays: roundDays({ low, high: Math.min(Math.max(offered * to, low * 1.5), answer.high) }, hash), urgent: false };
  }
  const days = offered * from < answer.low ? Math.ceil(answer.low / from / 5) * 5 : offered;
  return {
    delivery: delivery?.replace(/\d+/, String(days)), deadlineDays: roundDays({ low: days * from, high: Math.min(days * to, answer.high) }, hash),
    urgent: days === offered && days <= NEAR_DELIVERY_DAYS,
  };
}

type ToldBefore = { topic: ObjectionTopic; urgent: boolean; deadline: string | undefined; segment: IcpScenarioFacts["segment"] };

// The written stories about a delivery speak of a near date or of a lead who has nothing to use. For anybody else, and for a lead whose
// date the case does not know, the delay is in the past.
function deliveryStory({ sign }: NegotiationStory, { urgent, deadline }: ToldBefore): NegotiationStory {
  if (!urgent || !deadline || sign === PAST_DELAY_STORY.sign) return PAST_DELAY_STORY;
  return sign === DATED_STORY.sign ? { sign, reason: DATED_STORY.reason.replace("{data}", `daqui a ${deadline}`) } : ONGOING_PROBLEM_STORY;
}

// The story drawn for a negotiation alone, told by a lead who has already said who is buying, until when and what is going on.
function storyOf({ kind, story, literal }: DrawnStory, told: ToldBefore): NegotiationStory {
  const fitted = kind === "delivery" ? deliveryStory(story, told) : told.segment === "B2B" ? COMPANY_STORIES.get(story.sign) : undefined;
  if (!fitted) return story;
  return { sign: fitted.sign, reason: [fitted.reason, literal ? "" : STORY_BRIDGES[told.topic]].filter(Boolean).join(" ") };
}

// Told as the lead of level one tells them, in digits.
function icpAnswers({ budget, deadlineDays }: SaleFacts, icp: IcpScenarioFacts): NonNullable<IcpScenarioFacts["answers"]> {
  return {
    ...(numberIsSafe(icp, "budget") ? { budget: `R$ ${budget.toLocaleString("pt-BR")}` } : {}),
    ...(numberIsSafe(icp, "delivery") ? { delivery: deadlineDays < 2 ? `${Math.round(deadlineDays * 24)} horas` : `${deadlineDays} dias` } : {}),
  };
}

// The person the objection names is the one who decides.
function drawDecider(segment: IcpScenarioFacts["segment"], objection: string, topic: ObjectionTopic, seed: string): string {
  const shared = SHARED_DECIDERS[segment];
  const hash = stableHash(`${seed}:decider`);
  if (topic !== "opinion") return pick([DECIDES_ALONE, ...shared], hash);
  const named = new Set(stemsOf(objection));
  return shared.find((decider) => sharedStems(decider, named) > 0) ?? pick(shared, hash);
}

const withoutEnd = (text: string) => text.trim().replace(/[.!?]+$/, "");

// One line for each stage: the result shows them apart, and a fact of the AI may have two sentences.
const reasonOf = (clues: LeadCase["clues"]) => clues.map(({ fact }) => fact).join("\n");

function buildProblem(seed: string, kind: KnownKind, pain: string, market: string): Omit<LeadCase, "routine"> {
  const facts = { today: PROBLEM_FACTS.today, obstacle: PROBLEM_FACTS.obstacle[kind], impact: PROBLEM_FACTS.impact[kind] };
  const clues = DIAGNOSIS_STAGES.map(({ id: stage }) => ({ id: `${stage}-1`, stage, ...pick(facts[stage], stableHash(`${seed}:${stage}`)), decisive: true }));
  return {
    complaint: `${startsUpper(withoutEnd(pain))}.`, request: `ajuda na área de ${lowerInitial(withoutEnd(market))}`, requestFits: true,
    clues, need: pain, reason: reasonOf(clues), closing: SALE_PROBLEM_CLOSING,
  };
}

function drawObjection({ seed, phase, journey, tenantConfig }: SaleInput) {
  const { commonObjections, offerConditions = [] } = tenantConfig;
  const objection = drawPainPoint({ journey: { ...journey, id: `${journey.id}:objection` }, painPoints: commonObjections });
  const topic = objectionTopic(objection);
  // Counted by the times this objection came back, or two objections and two conditions would always make the same pairs.
  const returns = Math.floor(journey.consecutiveSimulationWins / commonObjections.length);
  // The true objections and the ones that hide something are mixed as in level three.
  const literal = !drawLeadMismatch({ seed, phase, journey, levelId: 3 });
  const drawn = drawStory({ seed, journey: { ...journey, consecutiveSimulationWins: returns }, registered: offerConditions, objection, literal }, topic);
  return { objection, topic, drawn };
}

// The whole case, with no AI: what the lead tells in the profile and in the problem already fits the offer and the objection that come later.
export function buildSaleSkeleton(input: SaleInput): SaleSkeleton {
  const { seed, levelId, phase, journey, tenantConfig } = input;
  const { icpCriteria, market } = tenantConfig;
  if (!icpCriteria) throw new Error("The sale case needs the ICP criteria");
  const mismatch = levelId === 4 && phase === "simulation" && drawLeadMismatch({ seed, phase, journey, levelId });
  const icp = buildIcpFacts(icpCriteria, seed, mismatch);
  const pain = drawPainPoint({ journey, painPoints: tenantConfig.productPainPoints });
  const { objection, topic, drawn } = drawObjection(input);
  const { conditions, preferredId, literal, fictional, payment, kind } = drawn;
  const numbers = { seed, icp, topic, delivery: drawn.delivery };
  const matched = matchBudget(numbers, drawOfferPrice({ seed, averageTicket: tenantConfig.averageTicket }) ?? RESERVE_OFFER_PRICE);
  const { budget } = matched;
  const price = kind === "discount" ? discountedPrice(budget, conditions.find(({ id }) => id === preferredId)!.text, stableHash(`${seed}:price`)) : matched.price;
  const { delivery, deadlineDays, urgent } = matchDeadline(numbers);
  const facts = { budget, decider: drawDecider(icp.segment, objection, topic, seed), deadlineDays };
  const answers = icpAnswers(facts, icp);
  const negotiation = {
    offer: { product: `Proposta de ${lowerInitial(withoutEnd(market))}`, price, payment, delivery },
    conditions, fictional, objection, ...storyOf(drawn, { topic, urgent, deadline: answers.delivery, segment: icp.segment }), literal, answerId: preferredId,
  };
  return {
    icp: { ...icp, answers },
    leadCase: buildProblem(seed, kind, pain, market),
    negotiation: { ...negotiation, hints: caseIdeas({ ...negotiation, routine: "", closing: { won: "", lost: "" } }, seed) },
    facts, pain,
  };
}

// The context is the routine itself, so the two never tell different lives.
function withProblem(leadCase: SaleSkeleton["leadCase"], { routine, problem, impact }: SaleVoice): LeadCase {
  if (!problem) return { ...leadCase, routine };
  const told: Partial<Record<DiagnosisStage, string>> = { today: routine, obstacle: problem, impact };
  // The question of a written fact fits that fact, so the one of the stage takes its place too.
  const clues = leadCase.clues.map((clue) => { const fact = told[clue.stage]; return fact ? { ...clue, fact, question: STAGE_QUESTIONS[clue.stage][0] } : clue; });
  return { ...leadCase, routine, clues, reason: reasonOf(clues) };
}

// The AI gives the case its voice, the problem included, and changes no number, objection or condition.
export function withVoice({ icp, leadCase, negotiation, facts }: SaleSkeleton, voice: SaleVoice): Pick<PedagogyScenario, "icp" | "leadCase" | "negotiation" | "sale"> {
  const { product, routine, closing, objection } = voice;
  return {
    icp,
    leadCase: withProblem(leadCase, voice),
    negotiation: { ...negotiation, offer: { ...negotiation.offer, product }, routine, closing },
    sale: { facts, objectionLine: objection },
  };
}
