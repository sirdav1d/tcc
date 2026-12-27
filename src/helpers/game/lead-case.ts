import { DIAGNOSIS_STAGES, IDEAS_PER_REPLY, MAX_SELLER_QUESTIONS, TOLD_FACT_SHARE } from "@/constants/pedagogy";
import { normalizePedagogyText } from "./pedagogy-crm";
import type { ConversationMoment, DiagnosisStage, LeadCase, LeadClue, ToldClue } from "@/types/pedagogy";

export function normalizeExcerpt(excerpt: string): string {
  return normalizePedagogyText(excerpt).replace(/[.!?;:,\s]+$/, "");
}

export function includesText(text: string, excerpt: string): boolean {
  const needle = normalizeExcerpt(excerpt);
  return needle !== "" && normalizePedagogyText(text).includes(needle);
}

// A weaker model writes the last line from the seller's side ("Entendi meu problema?") or asks for something else.
function asksToBeUnderstood(line: string) {
  return line.includes("?") && /\b(entendeu|entender|entendid[oa]|compreend\w+|clar[oa]|expliquei|explicar)\b/.test(normalizePedagogyText(line));
}

// Written without accents by the weaker models: these endings always carry them in Portuguese.
export const MISSING_ACCENT = /[a-z](?:cao|coes)\b/i;

// The product a text asks for: its first acronym ("PC") or long word that is neither a verb ("comprar") nor filler.
function mainProduct(text: string) {
  const words = (text.match(/\p{L}+/gu) ?? []).filter((word) => word.length >= 4 || /^[A-Z]{2,}$/.test(word)).map(normalizePedagogyText);
  return words.find((word) => !/..[aei]r$/.test(word) && !COMMON_STEMS.has(word.slice(0, 4)));
}

// A wrong request is another product, neither the need renamed nor a part of it. Asking for what the company sells would be right in most cases.
function requestIsWrong({ need, request }: LeadCase, opening: string, market: string) {
  const asked = mainProduct(request);
  return asked !== undefined && !normalizePedagogyText(need).includes(asked) && !stemsOf(market).includes(asked.slice(0, 4))
    && normalizePedagogyText(opening).includes(asked);
}

// The seller reaches the need by listening, so it has no data sheet.
function needIsFair(leadCase: LeadCase, opening: string, market: string) {
  const { need, reason, requestFits } = leadCase;
  return !/\d/.test(need) && !MISSING_ACCENT.test(`${need} ${reason}`) && (requestFits || requestIsWrong(leadCase, opening, market));
}

// A case is playable when every stage can be completed and nothing the player sees before asking gives the answer away.
export function caseIsPlayable(leadCase: LeadCase, opening: string, recentOpenings: string[], market = ""): boolean {
  const { clues, need, request, complaint, requestFits, closing } = leadCase;
  if (!needIsFair(leadCase, opening, market)) return false;
  const decisiveStages = new Set(clues.filter((clue) => clue.decisive).map((clue) => clue.stage));
  if (DIAGNOSIS_STAGES.some((stage) => !decisiveStages.has(stage.id))) return false;
  if (!Object.values(closing).every(asksToBeUnderstood)) return false;
  const current = normalizePedagogyText(opening);
  if (recentOpenings.some((recent) => normalizePedagogyText(recent) === current)) return false;
  if (!requestFits && includesText(opening, need)) return false;
  // The opening is only the request: the problem and the facts are what the seller has to find out.
  const heard = new Set(stemsOf(opening));
  const known = new Set([...COMMON_STEMS, ...stemsOf(request)]);
  if ([complaint, ...clues.map((clue) => clue.fact)].some((text) => sharedStems(text, heard, known) >= 2)) return false;
  return clues.every((clue) => !includesText(`${clue.topic} ${clue.question}`, need));
}

// Numbers and the first letters of longer words, so "ela comprou" reads as what was said with "comprei".
export const stemsOf = (text: string) => (normalizePedagogyText(text).match(/\d+|[a-z]{4,}/g) ?? []).map((word) => word.slice(0, 4));

// Words too common to show that two texts talk about the same thing.
export const COMMON_STEMS = new Set(["para", "como", "porq", "mais", "isso", "prec", "tudo", "esta", "muit", "pois", "entr", "quer"]);

export function sharedStems(text: string, others: ReadonlySet<string>, ignored: ReadonlySet<string> = new Set()) {
  return new Set(stemsOf(text).filter((stem) => others.has(stem) && !ignored.has(stem))).size;
}

function talksAbout(quote: string, fact: string) {
  const factStems = new Set(stemsOf(fact));
  const quoted = [...new Set(stemsOf(quote))];
  const shared = quoted.filter((stem) => factStems.has(stem));
  // One common word is enough only when it is most of a short excerpt ("já formatei") or a number.
  return shared.length >= 2 || shared.some((stem) => /\d/.test(stem)) || (shared.length === 1 && quoted.length <= 2);
}

// The AI sometimes goes on from the lead's words into the fields it has to fill in, and the player would read them.
const INTERNAL_TEXT = /[\s([{"]*\b(?:leadReplyText|toldClues?|clues?|question(?="?\s*:)|ids? utilizad[oa]s?|(?:today|obstacle|goal)-\d)\b[\s\S]*$/i;

// What is left of the object at the end of the reply, as in "receoso.`,". A quote that closes the lead's own words stays.
const OBJECT_REST = /(?:[\s"',]*[`}\]][\s"'`,}\]]*|["'],\s*)$/;

export function spokenText(reply: string): string {
  return reply.replace(INTERNAL_TEXT, "").replace(OBJECT_REST, "");
}

export const sentencesOf = (text: string) => text.split(/(?<=[.!?…])\s+/);

// The AI sometimes tells the same fact twice in one message, only changing the verb.
export function withoutRepetition(reply: string): string {
  const said = new Set<string>();
  return sentencesOf(reply).filter((sentence) => {
    const repeated = tellsFact(said, sentence);
    for (const stem of stemsOf(sentence)) said.add(stem);
    return !repeated;
  }).join(" ");
}

// The reply carries almost every word of the fact. A fact of one or two words would match by chance.
export function tellsFact(replyStems: ReadonlySet<string>, fact: string) {
  const size = new Set(stemsOf(fact)).size;
  return size >= 3 && sharedStems(fact, replyStems) / size >= TOLD_FACT_SHARE;
}

// The AI reports what it told and often points at the wrong clue, so the excerpt must be in the reply and talk about that fact.
// It also forgets to report a fact it told, which would keep the player asking for it: the whole reply is then the excerpt.
export function acceptedClues(told: ToldClue[], clues: LeadClue[], reply: string): ToldClue[] {
  const facts = new Map(clues.map((clue) => [clue.id, clue.fact]));
  const reported = told.filter(({ clueId, quote }) => facts.has(clueId) && includesText(reply, quote) && talksAbout(quote, facts.get(clueId)!));
  const reportedIds = new Set(reported.map((clue) => clue.clueId));
  const replyStems = new Set(stemsOf(reply));
  const forgotten = clues.filter((clue) => !reportedIds.has(clue.id) && tellsFact(replyStems, clue.fact));
  return [...reported, ...forgotten.map((clue) => ({ clueId: clue.id, quote: reply }))];
}

export function completedStages(clues: LeadClue[], toldIds: ReadonlySet<string>): DiagnosisStage[] {
  const missing = new Set(clues.filter((clue) => clue.decisive && !toldIds.has(clue.id)).map((clue) => clue.stage));
  return DIAGNOSIS_STAGES.map((stage) => stage.id).filter((id) => !missing.has(id));
}

// Price and budget belong to Level 4; the weaker models ask about them even when told not to.
const ABOUT_MONEY = /\b(preco|orcamento|verba|investir|investimento|gastar|pagar)\b/;

// The AI writes the ideas without knowing the need, but it can still guess it, or suggest what was already asked.
export function usefulIdeas(ideas: string[], context: { need: string; asked: string[]; refused?: RegExp }): string[] {
  const asked = context.asked.join("\n");
  const refused = context.refused ?? ABOUT_MONEY;
  const seen = new Set<string>();
  return ideas.filter((idea) => {
    const key = normalizeExcerpt(idea);
    return !refused.test(normalizePedagogyText(idea)) && !includesText(idea, context.need) && !includesText(asked, idea) && !seen.has(key) && seen.add(key);
  }).slice(0, IDEAS_PER_REPLY);
}

export function conversationMoment({ completed, questions }: { completed: number; questions: number }): ConversationMoment {
  if (questions >= MAX_SELLER_QUESTIONS) return "closed";
  return completed === DIAGNOSIS_STAGES.length ? "ready" : "conversation";
}
