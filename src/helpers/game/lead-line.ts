import { DECIDERS_IN_FIRST_PERSON } from "@/constants/handoff";
import { SALE_RESERVE_ANSWERS } from "@/constants/pedagogy";
import { COMMON_STEMS, sharedStems, stemsOf } from "./lead-case";
import { normalizePedagogyText } from "./pedagogy-crm";
import { readAmounts, sameAmount } from "./written-amounts";
import type { SimulationHistoryMessage } from "@/types/domain";
import type { PedagogyScenario } from "@/types/pedagogy";

// The case names who decides as somebody else, and the lead may be one of them.
export const deciderLine = (decider: string) => DECIDERS_IN_FIRST_PERSON.get(decider) ?? SALE_RESERVE_ANSWERS.decider.replace("{valor}", () => decider);

export const wordsOf = (text: string) => normalizePedagogyText(text).replace(/[^a-z0-9]+/g, " ").trim();

// "Preciso da garantia, ou trava a operação" after "Preciso de garantia, senão trava a operação" is the same line to whoever reads it.
const SAME_LINE_SHARE = 0.75;
export function saysTheSame(reply: string, line: string): boolean {
  const [own, other] = [reply, line].map((text) => new Set(stemsOf(text).filter((stem) => !COMMON_STEMS.has(stem))));
  const shorter = Math.min(own.size, other.size);
  return shorter > 2 && sharedStems(reply, other) >= shorter * SAME_LINE_SHARE;
}

type Said = { message: string; history: SimulationHistoryMessage[] };

// The weaker models answered with the seller's own message, or told the lead what the lead had just been told.
const COPIED_SHARE = 0.8;
const COPIED_MIN_WORDS = 6;
export function copiesSeller(reply: string, { history, message }: Said): boolean {
  const own = wordsOf(reply).split(" ");
  if (own.length < COPIED_MIN_WORDS) return false;
  return [message, ...history.filter(({ role }) => role === "user").map(({ content }) => content)].some((line) => {
    const written = new Set(wordsOf(line).split(" "));
    return own.filter((word) => written.has(word)).length >= own.length * COPIED_SHARE;
  });
}

export const linesOfLead = (history: SimulationHistoryMessage[]) => history.filter(({ role }) => role === "assistant").map(({ content }) => content);

// "Sim." and "Uso próprio." may come back in any conversation.
const REPEATED_MIN_WORDS = 3;
// Measured against the new line: "Meu computador trava quando jogo Cyberpunk" says more than "Meu computador trava quando jogo".
const REPEATED_SHARE = 0.85;
export function repeatsLead(reply: string, said: string[]): boolean {
  const words = wordsOf(reply);
  const own = new Set(stemsOf(reply).filter((stem) => !COMMON_STEMS.has(stem)));
  const isLine = words.split(" ").length >= REPEATED_MIN_WORDS;
  return said.some((line) => (isLine && wordsOf(line) === words) || (own.size > 2 && sharedStems(line, own) >= own.size * REPEATED_SHARE));
}

// What a model writes about its own text instead of speaking: "(continuando da frase anterior)", "Resposta não armazenada.", "Uma frase só: ..."
const ABOUT_THE_TEXT = /\((?:continu(?:a|ando|acao) d\w+|sem resposta|(?:resposta|observacao|obs|nota|mensagem|fala)(?: \w+)?:)[^)]*\)|^\W*resposta (?:nao )?(?:armazenada|registrada|disponivel|gerada|informada)\W*$|\buma frase so:|\bcomo (?:um |uma )?(?:modelo de linguagem|inteligencia artificial|assistente virtual)\b/;
export const isAboutTheText = (reply: string) => ABOUT_THE_TEXT.test(normalizePedagogyText(reply));

const CONFIRMS = /^(?:e )?(?:isso|sim|exato|exatamente|pois e|verdade|certo|aham)\b/;
const statements = (text: string) => text.split(/(?<=[.!?\n])\s+/).filter((sentence) => !sentence.trim().endsWith("?")).join(" ");

// A reply that is no answer at all: a note about the text, the question handed back, or what the seller has just stated, as if the lead were
// selling. Answering a question with its own words is how people confirm.
export function isNoAnswer(reply: string, { message, history }: Said): boolean {
  if (isAboutTheText(reply)) return true;
  if (reply.trim().endsWith("?")) return wordsOf(reply) === wordsOf(message) || copiesSeller(reply, { message, history });
  if (CONFIRMS.test(wordsOf(reply))) return false;
  return copiesSeller(reply, { message: statements(message), history: history.map((line) => ({ ...line, content: statements(line.content) })) });
}

// Being in no hurry to talk or to decide says nothing about the delivery.
const TALKING = "(?:respond|convers|decid|fal|explic|pergunt|pens|escolh|fech|escrev|analis|olh|trein|levant|assist|mostr)";
const NO_HURRY = [
  new RegExp(`(?<!\\b${TALKING}\\w* )\\b(?:nao (?:ha|tenho|temos|tem|estou com|estamos com)|sem|nenhuma) (?:nenhuma |muita |tanta )?(?:pressa|urgencia)\\b(?! (?:de|para|pra|em) (?:te |me |lhe )?${TALKING})`),
  /\bpode (?:entregar|mandar|enviar|chegar) (?:\w+ ){0,3}?(?:com calma|sem pressa|quando (?:der|puder|quiser))\b/,
  /\bnao (?:\w+ ){1,4}urgente\b/,
  /\bnao (?:tenho|temos|ha) (?:\w+ )?prazo\b|\b(?:prazo|entrega) nao e (?:um |nenhum )?problema\b/,
];

// "Posso esperar até 6 dias" tells the date, and "não há pressa" denies it.
const CAN_WAIT = /(?<!\bnao )\bposso (?:aguardar|esperar)\b(?! (?:a |o |por |pela |pelo )?(?:sua |seu |tua |teu )?(?:resposta|retorno|mensagem|contato|proposta)\b| (?:voce|vc|na |no |ai |aqui))/;

// The lead said that it was in no hurry and later complained about the days of the offer. When the case has a date, only a line that tells it
// may say so, and none when the offer takes longer than that date.
export function claimsNoHurry(reply: string, { sale, icp, negotiation }: PedagogyScenario): boolean {
  const deadline = icp?.answers?.delivery;
  if (!sale || !deadline) return false;
  const text = normalizePedagogyText(reply);
  const inNoHurry = NO_HURRY.some((pattern) => pattern.test(text));
  if (!inNoHurry && !CAN_WAIT.test(text)) return false;
  const offered = readAmounts(negotiation?.offer.delivery ?? "").filter(({ kind }) => kind === "period");
  if (inNoHurry && offered.some(({ value }) => value > sale.facts.deadlineDays)) return true;
  const said = readAmounts(reply);
  return !readAmounts(deadline).some((own) => said.some((amount) => sameAmount(own, amount)));
}
