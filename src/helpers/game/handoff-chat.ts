import {
  ABOUT_MEETING, AGREED_QUESTION, ASKS_SOMETHING, ASKS_WHEN, CLEAR_QUESTIONS, DAY_NAMES, DECIDERS_IN_FIRST_PERSON, HANDOFF_LINES, REASON_QUESTION, REOPENS_OBJECTION, WAITS_FOR_YES, WIDE_QUESTIONS,
} from "@/constants/handoff";
import { SALE_RESERVE_ANSWERS, SALE_RESERVE_LINES } from "@/constants/pedagogy";
import { answerText, deadlineText, reviewCrm } from "./handoff-review";
import { claimsNoHurry, copiesSeller, isAboutTheText } from "./lead-line";
import { formatPrice } from "./level-three-progress";
import { deniesPurchase } from "./opportunity-record";
import { owedClues, reserveProfileTurn, writtenClues } from "./opportunity-reserve";
import { asksAboutProblem, asksPurchase, isCourtesy, questionsOf } from "./seller-question";
import { readAmounts, sameAmount, saysSomething, unaccented } from "./written-amounts";
import type { DiSCProfile, SimulationHistoryMessage } from "@/types/domain";
import type { PedagogyScenario, SaleFacts } from "@/types/pedagogy";

type PurchaseField = keyof typeof CLEAR_QUESTIONS;
type PurchaseFact = { field: PurchaseField; value: string; line: string };

// The purchase as the lead tells it. The company may have no criterion about any of these, and the CRM asks for the three.
export function purchaseOf({ budget, decider, deadlineDays }: SaleFacts): PurchaseFact[] {
  const money = formatPrice(budget).replace(/,00$/, "");
  const deadline = deadlineText(deadlineDays);
  const line = (written: string, value: string) => written.replace("{valor}", () => value);
  return [
    { field: "budget", value: money, line: line(SALE_RESERVE_ANSWERS.budget.number, money) },
    { field: "timing", value: deadline, line: line(SALE_RESERVE_ANSWERS.delivery.number, deadline) },
    { field: "authority", value: decider, line: DECIDERS_IN_FIRST_PERSON.get(decider) ?? line(SALE_RESERVE_ANSWERS.decider, decider) },
  ];
}

// The facts a question of the message asks for with no doubt. "Confirmando: 1500 e 14 dias?" names none of them, and asks for two.
function askedFacts(message: string, { sale }: PedagogyScenario): PurchaseFact[] {
  if (!sale) return [];
  const questions = questionsOf(message);
  const amounts = questions.filter((question) => WAITS_FOR_YES.test(question)).flatMap(readAmounts).filter(saysSomething);
  const waitsFor = (value: string) => readAmounts(value).some((own) => amounts.some((amount) => sameAmount(amount, own)));
  const asksFor = (field: PurchaseField) => (field === "budget" && asksPurchase(message, "budget")) || (field === "timing" && asksPurchase(message, "delivery"))
    || questions.some((question) => CLEAR_QUESTIONS[field].test(question));
  return purchaseOf(sale.facts).filter(({ field, value }) => asksFor(field) || waitsFor(value));
}

// With no AI there is no reply to lose, so a wider reading is better than asking the seller to repeat. "Tem pressa para a reunião?" is still
// about the meeting.
function widelyAskedFacts(message: string, scenario: PedagogyScenario): PurchaseFact[] {
  const clear = askedFacts(message, scenario);
  const text = questionsOf(message).join(" ") || unaccented(message);
  if (!scenario.sale || !ASKS_SOMETHING.test(text) || ABOUT_MEETING.test(text)) return clear;
  const named = new Set(clear.map(({ field }) => field));
  return purchaseOf(scenario.sale.facts).filter(({ field }) => named.has(field) || WIDE_QUESTIONS[field].test(text));
}

// The seller writes these in the CRM, so an answer that leaves one out is completed, and one that tells none gives way to the lines of the
// case. What counts as told is what the review of the CRM will take for told.
export function withPurchaseAnswers(reply: string, message: string, scenario: PedagogyScenario): string {
  const asked = askedFacts(message, scenario);
  if (!asked.length) return reply;
  const review = reviewCrm({ crm: Object.fromEntries(asked.map(({ field, value }) => [field, value])), scenario, leadTexts: [reply] });
  const told = new Set<string>(review.filter(({ verdict }) => verdict === "right").map(({ field }) => field));
  const missing = asked.filter(({ field }) => !told.has(field)).map(({ line }) => line);
  return (missing.length === asked.length ? missing : [reply, ...missing]).join(" ");
}

// The lead has already agreed: it does not go back to the objection, change the purchase or choose a day before the times come.
export function handoffReplyIsFair(reply: string, { message, history, scenario }: { message: string; history: SimulationHistoryMessage[]; scenario: PedagogyScenario }): boolean {
  const text = unaccented(reply);
  const asked = unaccented(message);
  // A day the seller has just named is only a yes.
  const bringsDay = ABOUT_MEETING.test(asked) && (text.match(DAY_NAMES) ?? []).some((day) => !asked.includes(day));
  return !bringsDay && !REOPENS_OBJECTION.test(text) && !isAboutTheText(reply) && !copiesSeller(reply, { history, message })
    && !claimsNoHurry(reply, scenario) && !deniesPurchase(reply, scenario, [message, ...history.map(({ content }) => content)]);
}

// The facts of the problem the message clearly asks for, or who is buying and the problem itself. A question about the meeting is about neither.
function caseLine(message: string, scenario: PedagogyScenario): string | undefined {
  const { leadCase, icp } = scenario;
  const facts = leadCase ? writtenClues(owedClues({ message, told: new Set(), leadCase })).leadReplyText : "";
  if (facts || (ABOUT_MEETING.test(unaccented(message)) && !asksAboutProblem(message))) return facts || undefined;
  return icp && reserveProfileTurn({ message, scenario: { ...scenario, sale: undefined } })?.leadReplyText;
}

// Every model failed: the words of the message say which line of the case answers it. One that asks nothing gets a nod.
export function reserveHandoffReply(message: string, scenario: PedagogyScenario, disc: DiSCProfile): string {
  const text = unaccented(message);
  const { nod, when, agreed } = HANDOFF_LINES[disc];
  const purchase = widelyAskedFacts(message, scenario).map(({ line }) => line);
  if (purchase.length) return purchase.join(" ");
  if (!ASKS_SOMETHING.test(text)) return nod;
  const { negotiation } = scenario;
  const lines: Array<[RegExp, string | undefined]> = [
    [ASKS_WHEN, when], [REASON_QUESTION, negotiation?.reason], [AGREED_QUESTION, negotiation && agreed.replace("{condicao}", () => answerText(negotiation))],
  ];
  const written = lines.find(([about, line]) => line && about.test(text))?.[1];
  const line = written ?? caseLine(message, scenario);
  if (line) return line;
  if (ABOUT_MEETING.test(text)) return when;
  return isCourtesy(message) ? nod : SALE_RESERVE_LINES[disc].askAgain;
}
