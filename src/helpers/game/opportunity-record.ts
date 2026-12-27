import { buildPendingChecklist, CHECKLIST_ID_BY_FACT_ID } from "./level-one-progress";
import { completedStages } from "./lead-case";
import { levelOneConversation, levelOneDecision } from "./level-one-decision";
import { offerLines } from "./level-three-progress";
import { figuresOf, skippedNegotiationTurn } from "./negotiation-turn";
import { citesAnother } from "./opportunity-case";
import { advanceSale, EMPTY_SALE } from "./opportunity";
import { normalizeText } from "./red-flags";
import { sentencesOf } from "./seller-question";
import type { GameLevelId, SimulationHistoryMessage } from "@/types/domain";
import type { AssessmentEvidence, LevelOneDecision, PedagogyScenario, SaleMoment, SaleProgress, SaleTurnFacts } from "@/types/pedagogy";
import type { SimulationPedagogyState, TurnKind } from "@/types/simulation";

export const saleLevel = (levelId: GameLevelId): SaleTurnFacts["levelId"] => (levelId === 5 ? 5 : 4);

const MONEY = /r\$ ?[\d.,]+(?: mil)?|[\d.,]+(?: mil)? reais/gi;
const ABOUT_RECEIVING = /\b(?:recebo|receber|entreg\w+|cheg(?:a|ar|ue|uem|asse)|prazo)\b/;
// What was lost, paid or waited for before, and what the lead charges: numbers of its life, not of this purchase.
const OF_ITS_LIFE = /\b(?:perd[ei]\w*|perco|perdendo|gast(?:ei|amos|ou)|pagu(?:ei|amos)|pagou|custou|custaram|cobr\w+|fatur\w+|ganh\w+|vend\w+|demorou|demoraram|ultim[oa]s?|(?:da )?outra vez|passad[oa]|antig[oa]|conserto|prejuizo|multa)\b/;
const OVER_BUDGET = /\b(?:acima|pass(?:ou|a|aram)|a mais|mais caro|alem|diferenca|falt(?:ou|a|am))\b/;
const BY_INSTALMENT = /\b(?:por mes|parcelas?|mensa\w+|vezes|cada)\b|\d ?x\b/;
// "Faz 3 dias que travou" and "depois das 18h" are not a wait.
const NOT_A_WAIT = /\b(?:faz|ha|tem) (?:uns |umas |mais de )?\d+ (?:dias?|mes(?:es)?|anos?|horas?|semanas?)|\b(?:as|das|ate as|la pelas) \d{1,2} ?(?:h|horas?)\b/g;
const PER_DAY = /\bpor (?:dia|semana|mes)\b/;
const ROUNDED = 0.2;
const near = (said: number, own: number) => Math.abs(said - own) <= own * ROUNDED;

type Purchase = { price: number | undefined; budget: number; instalments: number[] };

// The gap to the budget and a share of the price are other numbers of the same purchase.
function followsFrom(amount: number, text: string, { price, budget, instalments }: Purchase): boolean {
  if (price === undefined) return false;
  return (OVER_BUDGET.test(text) && near(amount, Math.abs(price - budget))) || (BY_INSTALMENT.test(text) && instalments.some((times) => near(amount, price / times)));
}

// The AI made up a budget and a date of its own, and the offer and the objection that come later speak of the ones in the case. A number
// the conversation already has may be said again, and one the case left out of the answers is for the lead to say. An amount or a time that a
// red flag asks about for another reason cannot be told from the ones of the purchase, so neither is checked there.
export function deniesPurchase(reply: string, { sale, negotiation, icp }: PedagogyScenario, heard: string[]): boolean {
  if (!sale) return false;
  const decided = (kind: "budget" | "delivery") => !icp?.answers || (icp.answers[kind] !== undefined && !citesAnother(icp, kind));
  const terms = negotiation ? [...offerLines(negotiation.offer), ...negotiation.conditions.map(({ text }) => text)] : [];
  const known = figuresOf([...heard, ...(negotiation ? offerLines(negotiation.offer) : [])].join("\n")).map(({ amount }) => amount);
  const money = new Set([sale.facts.budget, ...known]);
  const hours = new Set([sale.facts.deadlineDays * 24, ...known]);
  const purchase = { price: negotiation?.offer.price, budget: sale.facts.budget, instalments: terms.flatMap(figuresOf).filter(({ span, raw }) => !span && raw > 1 && raw <= 24).map(({ raw }) => raw) };
  return sentencesOf(reply).map(normalizeText).filter((text) => !OF_ITS_LIFE.test(text)).some((text) => {
    const said = (text.match(MONEY) ?? []).flatMap((amount) => figuresOf(amount));
    const wait = text.replace(NOT_A_WAIT, " ");
    const waits = ABOUT_RECEIVING.test(wait) && !PER_DAY.test(wait) ? figuresOf(wait).filter(({ span }) => span === "hora") : [];
    return (decided("budget") && said.some(({ amount }) => !money.has(amount) && !followsFrom(amount, text, purchase))) || (decided("delivery") && waits.some(({ amount }) => !hours.has(amount)));
  });
}

// The rule that ends a level one conversation, read from the evidence of the turn. `conversation` already ends with the seller's message.
export function profileClosed({ scenario, evidence, conversation }: { scenario: PedagogyScenario; evidence: AssessmentEvidence[]; conversation: SimulationHistoryMessage[] }): boolean {
  const known = new Set(evidence.filter((item) => item.kind === "observed").flatMap((item) => item.factIds).map((factId) => CHECKLIST_ID_BY_FACT_ID[factId] ?? factId));
  const checklist = buildPendingChecklist(scenario.icp?.criteria ?? null).map((item) => (known.has(item.id) ? { ...item, state: "answered" as const } : item));
  return levelOneConversation({ levelId: 1, messages: conversation.map((message) => ({ ...message, id: "" })), checklist }).closed;
}

type SkippedTurn = { state: SimulationPedagogyState; scenario: PedagogyScenario; levelId: GameLevelId; history: SimulationHistoryMessage[]; message: string };

// The injection gate turns a message away before anyone reads it. It counts as at the level of its moment: a question of the profile and a
// message of the offer, but not a question of the problem.
export function skippedSaleTurn({ state, scenario, levelId, history, message }: SkippedTurn): Pick<SimulationPedagogyState, "sale" | "negotiation"> {
  const sale = state.sale ?? EMPTY_SALE;
  if (sale.moment === "offer") return { negotiation: skippedNegotiationTurn(state.negotiation) };
  if (sale.moment !== "profile") return {};
  const closed = profileClosed({ scenario, evidence: state.evidence, conversation: [...history, { role: "user", content: message }] });
  return { sale: advanceSale(sale, { levelId: saleLevel(levelId), kind: "message", messages: history.length + 2, profileClosed: closed }).sale };
}

const MOMENTS: readonly SaleMoment[] = ["profile", "problem", "offer", "handoff"];

// How many messages the seller sent in each moment that is over. The current one is over only when the attempt is.
function sellerMessages({ startedAt }: SaleProgress, conversation: SimulationHistoryMessage[], ended: boolean): Partial<Record<SaleMoment, number>> {
  const starts = MOMENTS.flatMap((moment) => { const from = startedAt[moment]; return from === undefined ? [] : [{ moment, from }]; });
  const finished = ended ? starts : starts.slice(0, -1);
  return Object.fromEntries(finished.map(({ moment, from }, index) => [moment, conversation.slice(from, starts[index + 1]?.from).filter(({ role }) => role === "user").length]));
}

type SaleRecord = {
  sale: SaleProgress; scenario: PedagogyScenario; conversation: SimulationHistoryMessage[]; kind: TurnKind; ended: boolean;
} & Pick<SimulationPedagogyState, "diagnosis" | "negotiation" | "handoff">;

// What the seller did is told on every turn. What the case hides (whether the lead fits, what it objects to and what answers it) only once the
// attempt has ended, as the lead's DiSC is.
export function saleTelemetry({ sale, scenario, conversation, kind, ended, diagnosis, negotiation: progress, handoff }: SaleRecord) {
  // Only a qualified lead gets past the profile.
  const decision = levelOneDecision(kind) ?? (sale.moment === "profile" ? null : "qualify");
  return {
    moment: sale.moment,
    messages: sellerMessages(sale, conversation, ended),
    decision,
    // The case has one fact for each stage of the problem.
    ...(diagnosis ? { discovered: completedStages(scenario.leadCase?.clues ?? [], new Set(diagnosis.toldClues.map(({ clueId }) => clueId))) } : {}),
    ...(progress ? { mistakes: progress.mistakes } : {}),
    ...(handoff ? { reports: handoff.reports.length, wrongTimes: handoff.triedSlotIds.length } : {}),
    // The notice of a refused report names the wrong fields, but not the ones the lead never told.
    ...(ended && handoff ? { crm: Object.fromEntries(handoff.crm.map(({ field, verdict }) => [field, verdict])) } : {}),
    ...(ended ? revealedCase(scenario, decision) : {}),
  };
}

function revealedCase({ icp, negotiation }: PedagogyScenario, decision: LevelOneDecision | null) {
  const fits = icp?.failing === null;
  return {
    fits,
    decisionRight: decision && (decision === "qualify") === fits,
    objection: negotiation?.objection,
    literal: negotiation?.literal,
    answer: negotiation?.conditions.find(({ id }) => id === negotiation.answerId)?.text,
  };
}
