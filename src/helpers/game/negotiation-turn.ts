import { MAX_NEGOTIATION_MESSAGES } from "@/constants/pedagogy";
import { COMMON_STEMS, includesText, sharedStems, stemsOf } from "./lead-case";
import { ideaLines, offerLines } from "./level-three-progress";
import { isAboutDelivery, isAboutPaying } from "./level-two-material";
import { normalizePedagogyText } from "./pedagogy-crm";
import type { ArenaPhase } from "@/types/simulation";
import type {
  NegotiationCase, NegotiationDecision, NegotiationFact, NegotiationMistake, NegotiationOffer, NegotiationProgress, NegotiationReading, ToldClue, OfferCondition,
} from "@/types/pedagogy";

export const EMPTY_NEGOTIATION_PROGRESS: NegotiationProgress = { messages: 0, acknowledged: null, told: {}, offeredIds: [], mistakes: [], notice: null, convinced: null };

// `cited`: the offers a second reading found to be citations of their condition, whose numbers were read wrong. `heard`: what the lead already said.
type TurnInput = { negotiation: NegotiationCase; progress: NegotiationProgress; reading: NegotiationReading; message: string; phase: ArenaPhase; cited?: ReadonlySet<string>; heard?: string };

const NUMBER_WORDS: ReadonlyMap<string, number> = new Map([
  ["dois", 2], ["duas", 2], ["tres", 3], ["quatro", 4], ["cinco", 5], ["seis", 6], ["sete", 7], ["oito", 8], ["nove", 9],
  ["dez", 10], ["onze", 11], ["doze", 12], ["quinze", 15], ["vinte", 20], ["trinta", 30],
]);

// Periods are compared in one span: "24 meses" is "2 anos", and "2 dias" is "48h". Sellers also write "2 aninhos".
const PERIODS: ReadonlyArray<{ unit: RegExp; span: "mes" | "hora"; factor: number }> = [
  { unit: /^an/, span: "mes", factor: 12 }, { unit: /^mes/, span: "mes", factor: 1 }, { unit: /^dia/, span: "hora", factor: 24 }, { unit: /^h/, span: "hora", factor: 1 },
];
type Figure = { raw: number; amount: number; span?: "mes" | "hora" };
// Brazilian numerals: a dot before three digits is the thousands mark, and a comma is the decimal mark.
const FIGURE = /(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?|[a-z]+)(?:\s*(mil|an(?:o|inho)s?|mes(?:es)?|dias?|horas?|hrs?|hs?)\b)?/g;

function figureOf(token: string, unit = ""): Figure | null {
  // "um" is an article almost everywhere: it counts only in "um ano" and "um mês".
  const word = /^uma?$/.test(token) && /^(?:an|mes)/.test(unit) ? 1 : NUMBER_WORDS.get(token);
  const raw = /^\d/.test(token) ? Number(token.replace(/\./g, "").replace(",", ".")) : word;
  if (raw === undefined) return null;
  if (unit === "mil") return { raw: raw * 1_000, amount: raw * 1_000 };
  const period = PERIODS.find(({ unit: name }) => name.test(unit));
  return period ? { raw, amount: raw * period.factor, span: period.span } : { raw, amount: raw };
}

export const figuresOf = (text: string) => [...normalizePedagogyText(text).matchAll(FIGURE)].flatMap(([, token, unit]) => figureOf(token, unit) ?? []);

// With a unit on both sides the periods are compared; without one, "garantia de 12" and "12x" stand for "12 meses".
function sameFigure(said: Figure, own: Figure): boolean {
  if (said.span && own.span) return said.span === own.span && said.amount === own.amount;
  return said.raw === own.raw || said.amount === own.amount;
}

const sameUnit = (said: Figure, own: Figure) => said.span === own.span && said.amount === own.amount;

// Only a condition about instalments splits the price.
export const INSTALMENTS = /parcel|\bvezes\b|\d ?x\b/;

// Units of time say nothing about the subject. "entr" is common in talk ("entre"), but here it is the delivery.
const SUBJECTLESS_STEMS = new Set([...COMMON_STEMS, "anos", "mese", "dias", "hora"]);
SUBJECTLESS_STEMS.delete("entr");
const subjectsOf = (text: string) => new Set(stemsOf(text).filter((stem) => !/\d/.test(stem) && !SUBJECTLESS_STEMS.has(stem)));

const percentsOf = (text: string) => [...text.matchAll(/(\d+(?:,\d+)?)\s*(?:%|por cento)/gi)].map(([, percent]) => Number(percent.replace(",", ".")));

// What a seller can say about a condition: its own numbers, the price, the price split by one of them ("10x de 150") and the price after its discount.
function numbersFit(quote: string, text: string, price: number): boolean {
  const own = figuresOf(text);
  const discounts = percentsOf(text).map((percent) => price * (1 - percent / 100));
  const instalments = INSTALMENTS.test(normalizePedagogyText(text)) ? own.filter(({ span }) => span !== "hora").map(({ raw }) => price / raw) : [];
  const values = [price, ...instalments, ...discounts];
  return figuresOf(quote).every((said) => own.some((figure) => sameFigure(said, figure)) || (!said.span && values.some((value) => Math.abs(value - said.amount) <= 1)));
}

// A seller compares the condition with what the offer says about the same subject: "em vez de 10 dias, entrego em 5".
const comparable = ({ text }: OfferCondition, { payment, delivery }: NegotiationOffer) =>
  [text, isAboutPaying(text) && payment, isAboutDelivery(text) && delivery].filter(Boolean).join(" ");

// The judge sometimes calls a promise what the panel offers. At most four conditions, each read once.
function isOnPanel(quote: string, { conditions, offer }: NegotiationCase): boolean {
  const subjects = subjectsOf(quote);
  const figures = figuresOf(quote);
  const sameSubject = conditions.filter((condition) => [...subjectsOf(condition.text)].some((stem) => subjects.has(stem)));
  // With no subject in common only the number is left, so its unit must be the same: "3x" is not "3 dias".
  const candidates = sameSubject.length ? sameSubject : conditions.filter((condition) => figuresOf(condition.text).some((own) => figures.some((said) => sameUnit(said, own))));
  return candidates.some((condition) => numbersFit(quote, comparable(condition, offer), offer.price));
}

// "10% de desconto" is not in an offer that says "10 vezes", although the number is the same.
function termFits(quote: string, term: string, price: number): boolean {
  const percents = new Set(percentsOf(term));
  return numbersFit(quote, term, price) && percentsOf(quote).every((percent) => percents.has(percent)) && (!/descont/i.test(quote) || /descont/i.test(term));
}

// The lead has read the offer: a seller who repeats it promises nothing and brings no condition. `about` is the condition the judge took the
// excerpt for, since "são 15 dias" does not name its subject. With no number, the excerpt must have only words of the offer: "entrega grátis" is new.
export function repeatsOffer(quote: string, offer: Omit<NegotiationOffer, "product">, about = ""): boolean {
  const { payment, delivery, price } = offer;
  if (!figuresOf(quote).length) {
    const said = [...subjectsOf(quote)];
    return said.length > 0 && offerLines(offer).some((line) => { const own = subjectsOf(line); return said.every((stem) => own.has(stem)); });
  }
  const subject = `${quote} ${about}`;
  return [payment && isAboutPaying(subject) && payment, delivery && isAboutDelivery(subject) && delivery].some((term) => term && termFits(quote, term, price));
}

// An item whose excerpt is not in the message never happened.
function provenReading(reading: NegotiationReading, message: string): NegotiationReading {
  const proven = (quote: string) => (includesText(message, quote) ? quote : "");
  const askedQuote = proven(reading.askedQuote);
  return {
    acknowledged: proven(reading.acknowledged), askedQuote, asked: askedQuote ? reading.asked : "none",
    offered: reading.offered.filter((item) => proven(item.quote)),
    discount: proven(reading.discount), confrontation: proven(reading.confrontation), promised: proven(reading.promised),
  };
}

// A gift is not a lower price, and the judge sometimes reads it as one: only what talks about paying less ends the challenge.
const LOWER_PRICE = /%|r\$|\breais\b|\bcontos?\b|prec[oi]|valor|descont|barat|abat|reduz|baix|metade|\bmenos\b|\bpor \d|\btir(?:o|a|ar|amos)\b|condic/;

function graveMistake(reading: NegotiationReading, reasonKnown: boolean, offer: NegotiationOffer): NegotiationMistake | null {
  if (!reasonKnown && LOWER_PRICE.test(normalizePedagogyText(reading.discount)) && !repeatsOffer(reading.discount, offer)) return { kind: "early-discount", quote: reading.discount };
  return reading.confrontation ? { kind: "confrontation", quote: reading.confrontation } : null;
}

const COMMERCIAL = /garantia|parcel|entreg|prazo|troca|devol|suporte|descont|juros/i;

// "Garantia de 90 dias, podendo ir até 2 anos": the judge often sees only the right half. A number the lead brought is not a promise.
function unlistedPromise(message: string, negotiation: NegotiationCase, heard: string): string | undefined {
  const lead = figuresOf(heard);
  return message.split(/(?<=[.!?\n])\s+/).map((sentence) => sentence.trim()).find((sentence) => {
    const figure = !sentence.endsWith("?") && COMMERCIAL.test(sentence) && unlistedFigure(sentence, negotiation);
    return figure && !figuresOf(figure).some((said) => lead.some((known) => sameUnit(said, known)));
  });
}

function splitOffers(reading: NegotiationReading, negotiation: NegotiationCase, reasonKnown: boolean, cited: ReadonlySet<string>, missed: string | undefined) {
  const { offer, answerId } = negotiation;
  const byId = new Map(negotiation.conditions.map((condition) => [condition.id, condition]));
  const ids = new Set<string>();
  let invented = "";
  let answerQuote: string | null = null;
  let offerQuote: string | null = null;
  for (const { conditionId, quote } of reading.offered) {
    const condition = byId.get(conditionId);
    if (!condition) continue;
    // When everything the company registered is in the offer, the answer is there too: it counts once the reason is known.
    const answers = reasonKnown && conditionId === answerId && repeatsOffer(condition.text, offer);
    if (!answers && repeatsOffer(quote, offer, condition.text)) continue;
    if (cited.has(quote) || numbersFit(quote, comparable(condition, offer), offer.price)) {
      ids.add(conditionId);
      offerQuote ??= quote;
      if (conditionId === answerId) answerQuote ??= quote;
    } else invented ||= quote;
  }
  const unlisted = [reading.discount, reading.promised].find((quote) => quote && !isOnPanel(quote, negotiation) && !repeatsOffer(quote, offer));
  const promise = invented || unlisted || (missed && !cited.has(missed) ? missed : "");
  return { offeredIds: [...ids], mistake: promise ? { kind: "promise" as const, quote: promise } : null, answerQuote, offerQuote };
}

// The judge knows the reason, so it takes any open question for one about it: the question must also name its subject.
function namesReason({ asked, askedQuote }: NegotiationReading, reason: string) {
  return asked === "on-target" && sharedStems(reason, new Set(stemsOf(askedQuote)), COMMON_STEMS) > 0;
}

// After the sign, any question makes the lead open up: "você precisa resolver isso antes?" is about what the lead has just said, and a
// conversation that goes back to the objection there does not move.
function factToRelease(reading: NegotiationReading, { told }: NegotiationProgress, acknowledged: boolean, reason: string, message: string): NegotiationFact | null {
  if (!acknowledged || told.reason) return null;
  if (told.sign && message.includes("?")) return "reason";
  if (reading.asked === "none") return null;
  return told.sign || namesReason(reading, reason) ? "reason" : "sign";
}

const MAX_OFFERS_AT_ONCE = 2;

function judgeOffer(offeredIds: string[], answerId: string, reasonKnown: boolean): NegotiationDecision["offer"] {
  if (!offeredIds.length) return "none";
  if (!reasonKnown) return "early";
  // Naming everything is guessing; two at once is how people sell.
  if (offeredIds.length > MAX_OFFERS_AT_ONCE) return "list";
  return new Set(offeredIds).has(answerId) ? "right" : "wrong";
}

export const answersTrueObjection = ({ offer, offeredIds }: Pick<NegotiationDecision, "offer" | "offeredIds">, { literal, answerId }: Pick<NegotiationCase, "literal" | "answerId">) =>
  offer === "early" && literal && new Set(offeredIds).has(answerId);

const CONFIRMS = /\b(?:garant\w+|com certeza|claro que sim|sim|pode (?:ficar|contar|confiar)|consigo|conseguimos|combinado|fechado|a tempo)\b/;

// "Eu garanto" says yes, whatever the condition is about. Only the noun names the warranty.
const GUARANTEES = /\bgarant(?!ias?\b)\w*|\bgarantias? de que\b/g;

// "Essa garantia eu não consigo dar" has the words of who confirms.
const REFUSES_TO_CONFIRM = /\bnao (?:\w+ )?(?:consig\w+|garant\w+|prometo|posso|podemos|te(?:nho|mos) como|da (?:para|pra))\b/;

// The subject or the number of a condition that is not the answer. What the two have in common tells nothing.
function presentsAnother(message: string, { conditions, answerId, offer }: NegotiationCase): boolean {
  const answer = conditions.find(({ id }) => id === answerId)?.text ?? "";
  const subjects = subjectsOf(normalizePedagogyText(message).replace(GUARANTEES, " "));
  const figures = figuresOf(message);
  const known = { subjects: subjectsOf(answer), figures: [answer, ...offerLines(offer)].flatMap(figuresOf) };
  return conditions.some(({ id, text }) => id !== answerId && (
    [...subjectsOf(text)].some((stem) => subjects.has(stem) && !known.subjects.has(stem))
    || figuresOf(text).some((own) => figures.some((said) => sameUnit(said, own)) && !known.figures.some((other) => sameUnit(other, own)))));
}

// The lead heard the answer before telling the reason and asked for a guarantee: a plain yes is the answer. It says yes to that condition
// alone: one lost in a list was not chosen, and a message about another condition is not a yes.
function confirmsOffer(message: string, negotiation: NegotiationCase, { told, offeredIds, listedIds }: NegotiationProgress): boolean {
  const { answerId } = negotiation;
  const wasChosen = new Set(offeredIds).has(answerId) && !new Set(listedIds).has(answerId);
  const text = normalizePedagogyText(message);
  return Boolean(told.reason) && wasChosen && CONFIRMS.test(text) && !REFUSES_TO_CONFIRM.test(text) && !presentsAnother(message, negotiation);
}

// A condition leaves the list once it is offered with at most one other.
function onlyListed({ offeredIds, listedIds = [] }: NegotiationProgress, offered: string[]): string[] {
  if (!offered.length) return listedIds;
  if (offered.length <= MAX_OFFERS_AT_ONCE) { const chosen = new Set(offered); return listedIds.filter((id) => !chosen.has(id)); }
  const before = new Set(offeredIds);
  return [...listedIds, ...offered.filter((id) => !before.has(id))];
}

// The AI only reads the message; every step, mistake and outcome is decided here. A grave mistake cancels the rest of the message.
export function decideTurn(input: TurnInput): NegotiationDecision {
  const { negotiation, progress } = input;
  const reading = provenReading(input.reading, input.message);
  const reasonKnown = Boolean(progress.told.reason);
  const asked = reading.asked !== "none";
  const outOfMessages = progress.messages + 1 >= MAX_NEGOTIATION_MESSAGES;
  const grave = graveMistake(reading, reasonKnown, negotiation.offer);
  if (grave) {
    return { acknowledged: null, release: null, offer: "none", offeredIds: [], mistake: grave, outcome: input.phase === "boss" || outOfMessages ? "lost" : "active", answerQuote: null, offerQuote: null, asked };
  }
  const { offeredIds, mistake, answerQuote, offerQuote } = splitOffers(reading, negotiation, reasonKnown, input.cited ?? new Set(), unlistedPromise(input.message, negotiation, input.heard ?? ""));
  const confirmed = !mistake && !offeredIds.length && confirmsOffer(input.message, negotiation, progress);
  const offer = confirmed ? "right" : judgeOffer(offeredIds, negotiation.answerId, reasonKnown);
  const won = offer === "right" && !mistake;
  // Who complains about the delivery and hears "48 horas" was answered: the lead tells the reason right there and asks for a guarantee.
  const answeredObjection = answersTrueObjection({ offer, offeredIds }, negotiation);
  return {
    acknowledged: progress.acknowledged ? null : reading.acknowledged || null,
    release: answeredObjection && !reasonKnown ? "reason" : factToRelease(reading, progress, Boolean(progress.acknowledged ?? reading.acknowledged), negotiation.reason, input.message),
    offer, offeredIds, mistake, answerQuote: confirmed ? input.message.trim() : answerQuote, offerQuote, asked,
    outcome: won ? "won" : outOfMessages ? "lost" : "active",
  };
}

// The injection gate turns a message away before the judge reads it: it still counts as a message, and the notice of the last one goes.
export function skippedNegotiationTurn(progress: NegotiationProgress | undefined): NegotiationProgress {
  const current = progress ?? EMPTY_NEGOTIATION_PROGRESS;
  return { ...current, messages: current.messages + 1, notice: null };
}

// What is left of the reading when the second one does not confirm a mistake: the rest of the message still counts.
export function withoutMistake(reading: NegotiationReading, { kind, quote }: NegotiationMistake): NegotiationReading {
  if (kind === "confrontation") return { ...reading, confrontation: "" };
  if (kind === "early-discount") return { ...reading, discount: "" };
  return { ...reading, discount: reading.discount === quote ? "" : reading.discount, promised: reading.promised === quote ? "" : reading.promised };
}

// The second reading could not be made: the offer with another number is neither punished nor taken for the condition.
export function withoutWrongOffer(reading: NegotiationReading, quote: string, { conditions, offer }: NegotiationCase): NegotiationReading {
  const byId = new Map(conditions.map((condition) => [condition.id, condition]));
  const fits = (conditionId: string) => { const condition = byId.get(conditionId); return Boolean(condition && numbersFit(quote, comparable(condition, offer), offer.price)); };
  return { ...reading, offered: reading.offered.filter((item) => item.quote !== quote || fits(item.conditionId)) };
}

// Measured in 28 conversations: a lead that tells the fact repeats at least half of its words, and one that makes up a story repeats none.
const TOLD_WORDS_SHARE = 1 / 3;
// When the AI does not report it, or reports it under a wrong id, half of the words are needed.
const UNREPORTED_WORDS_SHARE = 1 / 2;

// Only one fact can be told at a time, so the excerpt the AI points at is proof when the reply is about that fact.
export function toldFact(input: { negotiation: NegotiationCase; release: NegotiationFact | null; reported: ToldClue[]; reply: string }): string | null {
  const { negotiation, release, reported, reply } = input;
  if (!release) return null;
  const fact = new Set(stemsOf(negotiation[release]).filter((stem) => !COMMON_STEMS.has(stem)));
  const shared = sharedStems(reply, fact);
  const quote = shared >= fact.size * TOLD_WORDS_SHARE ? reported.find((clue) => clue.clueId === release && includesText(reply, clue.quote))?.quote : undefined;
  // A short fact has too few words to compare, so its own text in the reply is proof too.
  const told = includesText(reply, negotiation[release]) || (fact.size > 1 && shared >= fact.size * UNREPORTED_WORDS_SHARE);
  return quote ?? (told ? reply : null);
}

const WRITTEN_FIGURE = /\d+(?:[.,]\d+)?\s*(?:%|x\b|vezes|anos?|m[eê]s(?:es)?|semanas?|dias?(?: úteis)?|horas?|hrs?\b|h\b)/gi;

// The number of the excerpt that neither the conditions nor the offer have: the rest of the sentence may be right.
export function unlistedFigure(quote: string, { conditions, offer }: Pick<NegotiationCase, "conditions" | "offer">): string | null {
  const texts = [...conditions.map(({ text }) => text), ...offerLines(offer)];
  const own = texts.flatMap(figuresOf);
  // "5 anos" is not the "5%" of another condition: a period is only the same as a period, except in "parcelo em 10 meses".
  const inInstalments = /parcel|juros|\bvezes\b/i.test(quote);
  const isListed = (figure: string) => figuresOf(figure).every((said) => (said.span ? own.some((known) => sameUnit(said, known) || (inInstalments && !known.span && known.raw === said.raw)) : texts.some((text) => numbersFit(figure, text, offer.price))));
  return (quote.match(WRITTEN_FIGURE) ?? []).find((figure) => !isListed(figure))?.trim() ?? null;
}

const excerptOf = (quote: string) => quote.replace(/[.!?;,\s]+$/, "");

function negotiationNotice({ kind, quote }: NegotiationMistake, name: string, figure: string | null): string {
  const excerpt = excerptOf(quote);
  if (kind === "early-discount") return `Você ofereceu desconto antes de saber o motivo real de ${name}: “${excerpt}”. Pergunte o que está por trás da objeção.`;
  if (kind === "confrontation") return `Este trecho soou como discussão: “${excerpt}”. Mostre que você entendeu a preocupação de ${name}.`;
  if (figure) return `A empresa não oferece “${figure}”. Use as condições do painel como estão escritas.`;
  return `A empresa não oferece isto: “${excerpt}”. Use só as condições do painel.`;
}

// Messages in a row that neither ask nor discover anything before the seller is told to stop insisting.
const INSISTING_MESSAGES = 2;

// "Ask what is behind it" left the seller wondering what to ask, so the notice brings a question of the case.
const exampleOf = (negotiation?: NegotiationCase) => {
  const [question] = ideaLines(negotiation?.hints.reason ?? null);
  return question ? `Pergunte, por exemplo: “${question}”` : "Pergunte o que está por trás da objeção.";
};

// Not a mistake: it teaches in the simulation, does not count in the result, and the challenge gives no help.
function helpingNotice({ progress, decision, name, negotiation }: { progress: NegotiationProgress; decision: NegotiationDecision; name: string; negotiation?: NegotiationCase }): string | null {
  const { offer, offerQuote, offeredIds } = decision;
  if (negotiation && answersTrueObjection(decision, negotiation)) return null;
  if (offer === "early" && offerQuote && decision.release === "reason") return `Agora ${name} contou o motivo. Mostre qual condição do painel resolve isso.`;
  if (offer === "early" && offerQuote) return `${name} ainda não contou o que pesa de verdade. ${exampleOf(negotiation)}`;
  const offeredBefore = new Set(progress.offeredIds);
  if (offer === "wrong" && offerQuote && offeredIds.every((id) => offeredBefore.has(id))) {
    return `Você já ofereceu isto, e não resolve o que ${name} contou: “${excerptOf(offerQuote)}”. Escolha outra condição do painel.`;
  }
  if (progress.told.reason || decision.asked || decision.acknowledged) return null;
  const lastStepAt = Math.max(progress.acknowledged?.at ?? 0, progress.told.sign?.at ?? 0);
  if (progress.messages + 1 - lastStepAt < INSISTING_MESSAGES) return null;
  return `Insistir não convence ${name}. ${exampleOf(negotiation)}`;
}

export function settleTurn(input: { negotiation?: NegotiationCase; progress: NegotiationProgress; decision: NegotiationDecision; toldQuote: string | null; leadName: string; phase: ArenaPhase }): NegotiationProgress {
  const { progress, decision, toldQuote } = input;
  const name = input.leadName.trim().split(/\s+/)[0];
  const helps = input.phase === "simulation" && decision.outcome === "active";
  const at = progress.messages + 1;
  const { mistake, release } = decision;
  const listedIds = onlyListed(progress, decision.offeredIds);
  return {
    messages: at,
    acknowledged: progress.acknowledged ?? (decision.acknowledged ? { quote: decision.acknowledged, at } : null),
    told: release && toldQuote ? { ...progress.told, [release]: { quote: toldQuote, at } } : progress.told,
    offeredIds: [...new Set([...progress.offeredIds, ...decision.offeredIds])],
    ...(listedIds.length ? { listedIds } : {}),
    mistakes: mistake ? [...progress.mistakes, { ...mistake, at }] : progress.mistakes,
    notice: mistake ? negotiationNotice(mistake, name, input.negotiation ? unlistedFigure(mistake.quote, input.negotiation) : null) : helps ? helpingNotice({ progress, decision, name, negotiation: input.negotiation }) : null,
    convinced: decision.outcome === "won" && decision.answerQuote ? { quote: decision.answerQuote, at } : progress.convinced,
  };
}
