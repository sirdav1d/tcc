import { DIAGNOSIS_STAGES, IDEAS_PER_REPLY, MAX_SELLER_QUESTIONS, STAGE_QUESTIONS, TOLD_FACT_SHARE } from "@/constants/pedagogy";
import { normalizePedagogyText } from "./pedagogy-crm";
import { askedStages, asksEffect, commentsOnProblem } from "./seller-question";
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

// A lead that asked for a processor had a video card as the request of its case, and the diagnosis was judged by the card.
function opensWithRequest(request: string, opening: string) {
  const asked = mainProduct(request);
  return asked === undefined || normalizePedagogyText(opening).includes(asked) || sharedStems(request, new Set(stemsOf(opening)), COMMON_STEMS) > 0;
}

// The seller reaches the need by listening, so it has no data sheet.
function needIsFair(leadCase: LeadCase, opening: string, market: string) {
  const { need, reason, requestFits } = leadCase;
  return !/\d/.test(need) && !MISSING_ACCENT.test(`${need} ${reason}`) && (requestFits ? opensWithRequest(leadCase.request, opening) : requestIsWrong(leadCase, opening, market));
}

// Who has a problem wants to be rid of it, and what was tried before sells nothing.
export const ASKS_THE_OBVIOUS = /\bo que (?:voce )?ja tent\w+|\bja (?:\w+ )?tent\w+ (?:\w+ )?(?:resolver|arrumar|consertar|mudar)\b|\bo que (?:voce )?espera\b|\bgostaria que\b/;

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
  return clues.every((clue) => !includesText(`${clue.topic} ${clue.question}`, need) && !ASKS_THE_OBVIOUS.test(normalizePedagogyText(clue.question)));
}

// Numbers and the first letters of longer words, so "ela comprou" reads as what was said with "comprei".
export const stemsOf = (text: string) => (normalizePedagogyText(text).match(/\d+|[a-z]{4,}/g) ?? []).map((word) => word.slice(0, 4));

// Words too common to show that two texts talk about the same thing.
export const COMMON_STEMS = new Set(["para", "como", "porq", "mais", "isso", "prec", "tudo", "esta", "muit", "pois", "entr", "quer"]);

export function sharedStems(text: string, others: ReadonlySet<string>, ignored: ReadonlySet<string> = new Set()) {
  return new Set(stemsOf(text).filter((stem) => others.has(stem) && !ignored.has(stem))).size;
}

// Names in the middle of a sentence: a program, a game or a brand.
export const namesIn = (text: string) => [...text.matchAll(/(?<![.!?]\s*|^)\p{Lu}[\p{L}\d]*\p{Ll}[\p{L}\d]*/gu)].map(([name]) => normalizePedagogyText(name));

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

// "Trava no Unity e no Blender" tells what the lead uses in the middle of a complaint: every name of the fact, when it has more than one, or
// half of them and two other words of it.
function tellsUse(said: ReadonlySet<string>, { stage, fact }: LeadClue) {
  const names = stage === "today" ? new Set(namesIn(fact).flatMap(stemsOf)) : new Set<string>();
  const named = [...names].filter((stem) => said.has(stem)).length;
  if (named > 1 && named === names.size) return true;
  return named > 0 && named * 2 >= names.size && sharedStems(fact, said, COMMON_STEMS) - named >= 2;
}

// "Ele trava, mas dá para continuar" tells a problem that the case describes with other words, when both name the same failure.
const FAILURES = /\b(?:trav|engasg|congel|deslig|reinici|demor|lent|falh|quebr|queim|esquent|defeito|erro)\w*/g;
const NO_FAILURE = /\b(?:nao|nem|nunca) (?:\w+ )?(?:trav|engasg|congel|deslig|reinici|demor|falh|quebr|queim|esquent)/;
const failuresIn = (text: string) => normalizePedagogyText(text).match(FAILURES)?.map((word) => word.slice(0, 4)) ?? [];
function tellsProblem(said: string, { stage, decisive, fact }: LeadClue) {
  if (stage !== "obstacle" || !decisive || NO_FAILURE.test(normalizePedagogyText(said))) return false;
  const told = new Set(failuresIn(said));
  return failuresIn(fact).some((failure) => told.has(failure));
}

const CONFIRMS = /^(?:sim|exat\w+|isso(?: mesmo| ai)?[,.!])/;

// The AI reports what it told and often points at the wrong clue, so the excerpt must be in the reply and talk about that fact.
// It also forgets to report a fact it told, which would keep the player asking for it: the whole reply is then the excerpt. A "sim" tells
// what the seller has just said in `message`.
export function acceptedClues(told: ToldClue[], clues: LeadClue[], reply: string, message = ""): ToldClue[] {
  const facts = new Map(clues.map((clue) => [clue.id, clue.fact]));
  const reported = told.filter(({ clueId, quote }) => facts.has(clueId) && includesText(reply, quote) && talksAbout(quote, facts.get(clueId)!));
  const reportedIds = new Set(reported.map((clue) => clue.clueId));
  const heard = CONFIRMS.test(normalizePedagogyText(reply)) ? `${message} ${reply}` : reply;
  const said = new Set(stemsOf(heard));
  const forgotten = clues.filter((clue) => !reportedIds.has(clue.id) && (tellsFact(said, clue.fact) || tellsUse(said, clue) || tellsProblem(heard, clue)));
  return [...reported, ...forgotten.map((clue) => ({ clueId: clue.id, quote: reply }))];
}

// The stages of this case: the sales, and the attempts of level two from before, have no consequence.
export function stagesOf(clues: LeadClue[]): DiagnosisStage[] {
  const present = new Set(clues.filter(({ decisive }) => decisive).map(({ stage }) => stage));
  return DIAGNOSIS_STAGES.map(({ id }) => id).filter((id) => present.has(id));
}

export function completedStages(clues: LeadClue[], toldIds: ReadonlySet<string>): DiagnosisStage[] {
  const missing = new Set(clues.filter((clue) => clue.decisive && !toldIds.has(clue.id)).map((clue) => clue.stage));
  return stagesOf(clues).filter((id) => !missing.has(id));
}

// The stages a message asks for. The consequence waits for the problem: who asks for it first hears the problem.
export function requestedStages(message: string, clues: LeadClue[], told: ReadonlySet<string>): ReadonlySet<DiagnosisStage> {
  const stages = stagesOf(clues);
  if (!stages.includes("impact")) return askedStages(message);
  const asked = new Set(askedStages(message, { impact: true }));
  if (completedStages(clues, told).includes("obstacle")) return asksEffect(message) || commentsOnProblem(message) ? asked.add("impact") : asked;
  if (asked.has("impact") && !asked.has("obstacle")) {
    asked.delete("impact");
    asked.add("obstacle");
  }
  return asked;
}

const ASKING_STEMS = Object.values(STAGE_QUESTIONS).flat().flatMap(stemsOf);

// A guess about the consequence. The ones of a sales manual have an obvious answer, and a name the lead has not said gives a fact away.
const MANUAL_QUESTION = /\bo que acontece\b|\bimpacto\b|\bconsequencia|\bafeta\b|_|^(?:e )?(?:como|qual|quais)\b/;
const isGuess = (question: string, heard: string) =>
  !MANUAL_QUESTION.test(normalizePedagogyText(question)) && !/\d/.test(question) && namesIn(question).every((name) => normalizePedagogyText(heard).includes(name));
// The words of the models of the question, and what anyone would guess without having heard the consequence.
const GUESSED_STEMS = stemsOf("chega perder quando isso acontece atrasou deixou hora partida edição arquivo cliente equipe chefe entregar trabalho terminar fazer feito alguma alguém importante");

// The AI wrote "Que programa você usa para criar modelos 3D?" before the lead had said a word about 3D. A question that tells a fact, or that
// is not about its stage, gives way to a ready one.
export function withFairQuestions(clues: LeadClue[], opening: string, market: string): LeadClue[] {
  const facts = new Set(clues.flatMap(({ fact }) => stemsOf(fact)));
  const known = new Set([...COMMON_STEMS, ...ASKING_STEMS, ...stemsOf(`${opening} ${market}`)]);
  const used = new Set(clues.map(({ question }) => question));
  // The consequence is asked last, when the lead has told the main facts of the other stages.
  const heard = [opening, ...clues.flatMap(({ stage, decisive, fact }) => (decisive && stage !== "impact" ? [fact] : []))].join("\n");
  const guessed = new Set([...known, ...GUESSED_STEMS, ...stemsOf(heard)]);
  const isFair = ({ stage, question }: LeadClue) => (stage === "impact" ? isGuess(question, heard) && sharedStems(question, facts, guessed) === 0 : sharedStems(question, facts, known) === 0);
  return clues.map((clue) => {
    if (askedStages(clue.question, { impact: true }).has(clue.stage) && isFair(clue)) return clue;
    const question = STAGE_QUESTIONS[clue.stage].find((ready) => !used.has(ready)) ?? clue.question;
    used.add(question);
    return { ...clue, question };
  });
}

// What to ask next: only the stages still open, taking turns when two are, and going on from what the lead has told when one is done. The
// consequence comes last, because its question names the problem. Written with the case and not by an AI in the conversation, which
// followed the last detail and left the stage behind in 88 of its 105 ideas. Each one makes the lead tell the fact of the stage.
export function stageIdeas({ clues, need, told, asked }: { clues: LeadClue[]; need: string; told: ReadonlySet<string>; asked: string[] }): string[] {
  const done = new Set(completedStages(clues, told));
  const missing = stagesOf(clues).filter((id) => !done.has(id));
  const next = missing.length > 1 ? missing.filter((id) => id !== "impact") : missing;
  const open = next.map((id) =>
    [...clues.flatMap(({ stage, question }) => (stage === id ? [question] : [])), ...STAGE_QUESTIONS[id]].filter((question) => askedStages(question, { impact: true }).has(id)));
  const turns = Array.from({ length: Math.max(0, ...open.map(({ length }) => length)) }, (_, turn) => open.flatMap((questions) => questions[turn] ?? []));
  const ideas = usefulIdeas(turns.flat(), { need, asked });
  return done.size ? ideas.map((idea) => (/^e\s/i.test(idea) ? idea : `E ${idea.charAt(0).toLowerCase()}${idea.slice(1)}`)) : ideas;
}

// What the lead loses, and the day something happened.
const LOSS = /\b(?:perc[oa]|perd(?:i|e|emos|eu|er|endo|ia)|atras(?:o|a|ei|ou|ar|ando)|prejuizo|prejudic\w+|refiz|refaco|refazer|recomec\w+|deix(?:o|ei) de|gast(?:ei|ando)|nao (?:consigo|consegui|da para|da pra|deu para|deu pra) (?:terminar|entregar|acabar|concluir|enviar|jogar|trabalhar|recuperar|salvar|continuar|usar|fazer))\b/;
const NO_LOSS = /\bnao (?:\w+ ){0,2}?(?:perc|perd|atras|prejudic)/;
const EPISODE = /\b(?:ontem|anteontem|(?:semana|mes|ano) passad[oa]|ultim[oa] (?:segunda|terca|quarta|quinta|sexta|sabado|domingo|semana|mes)|n[ao] (?:segunda|terca|quarta|quinta|sexta|sabado|domingo))\b/;
export const tellsLoss = (text: string) => { const said = normalizePedagogyText(text); return LOSS.test(said) && !NO_LOSS.test(said); };

// The lead was asked what goes wrong, and the AI went on to what was lost. One sentence that tells both stays whole.
export function withoutLoss(reply: string): string {
  const kept = sentencesOf(reply).filter((sentence) => !tellsLoss(sentence));
  return kept.length ? kept.join(" ") : reply;
}

// A match had "na terça, o jogo travou durante uma ranqueada" as the problem and "perdi uma ranqueada na terça" as the impact: one event in two
// stages. The problem is what goes wrong, whatever the day, and the impact tells something else. A stage left without facts refuses the case.
export const plainProblem = (text: string) => sentencesOf(text).filter((sentence) => !tellsLoss(sentence) && !EPISODE.test(normalizePedagogyText(sentence))).join(" ");
export function withPlainProblem(clues: LeadClue[]): LeadClue[] {
  const problem = clues.flatMap((clue) => { const fact = clue.stage === "obstacle" ? plainProblem(clue.fact) : ""; return fact ? [{ ...clue, fact }] : []; });
  const told = new Set(problem.flatMap(({ fact }) => stemsOf(fact)));
  const impact = clues.filter((clue) => clue.stage === "impact" && !tellsFact(told, clue.fact));
  const renumbered = (stage: LeadClue[]) => stage.map((clue, index) => ({ ...clue, id: `${clue.stage}-${index + 1}`, decisive: index === 0 }));
  return [...clues.filter(({ stage }) => stage === "today"), ...renumbered(problem), ...renumbered(impact)];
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

export function conversationMoment({ completed, stages, questions }: { completed: number; stages: number; questions: number }): ConversationMoment {
  if (questions >= MAX_SELLER_QUESTIONS) return "closed";
  return completed === stages ? "ready" : "conversation";
}
