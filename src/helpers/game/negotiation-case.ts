import { NEGOTIATION_IDEAS, OBJECTION_TOPICS, type ObjectionTopic } from "@/constants/negotiation-ideas";
import { DIRECT_KINDS, HIDDEN_KINDS, NEGOTIATION_STORIES, STORY_BRIDGES, type ConditionKind, type NegotiationStory } from "@/constants/negotiation-stories";
import { BUDGET_TICKET_SPREAD, IDEAS_PER_REPLY, NEGOTIATION_CONDITIONS, NEGOTIATION_OPENING_EXAMPLES, NEGOTIATION_OPENING_MAX_WORDS } from "@/constants/pedagogy";
import { COMMON_STEMS, includesText, normalizeExcerpt, sharedStems, stemsOf, tellsFact } from "./lead-case";
import { isAboutDelivery, isAboutPaying } from "./level-two-material";
import { formatPrice } from "./level-three-progress";
import { figuresOf, INSTALMENTS, repeatsOffer } from "./negotiation-turn";
import { normalizePedagogyText } from "./pedagogy-crm";
import { stableHash } from "./personas";
import { drawPainPoint } from "./scenarios";
import type { DiSCProfile, UserJourney } from "@/types/domain";
import type { NegotiationCase, NegotiationOffer, OfferCondition } from "@/types/pedagogy";

// The seller reads the objection and the offer before asking, so their words give nothing away.
const knownStems = ({ objection, offer }: Pick<NegotiationCase, "objection" | "offer">) =>
  new Set([...COMMON_STEMS, ...stemsOf(`${objection} ${offer.payment ?? ""} ${offer.delivery ?? ""}`)]);

function openingIsFair(negotiation: Omit<NegotiationCase, "hints">, opening: string, recentOpenings: string[]) {
  const { reason, sign } = negotiation;
  const current = normalizeExcerpt(opening);
  const known = knownStems(negotiation);
  const heard = new Set(stemsOf(opening));
  return opening.trim().split(/\s+/).length <= NEGOTIATION_OPENING_MAX_WORDS
    && !recentOpenings.some((recent) => normalizeExcerpt(recent) === current)
    // The words of the objection and of the offer are ignored below, so a reason that only repeats the opening is caught here.
    && !includesText(opening, reason)
    && sharedStems(reason, heard, known) < 2
    && sharedStems(sign, heard, known) < 2;
}

// An idea helps the seller to ask; it never answers. When the objection is the reason itself, talking about it gives nothing away.
export function hintIsFair(hint: string, negotiation: Pick<NegotiationCase, "reason" | "objection" | "offer" | "conditions" | "literal">) {
  const { reason, conditions, literal } = negotiation;
  const said = new Set(stemsOf(hint));
  const known = knownStems(negotiation);
  return !normalizePedagogyText(hint).includes("desconto")
    && [...(literal ? [] : [reason]), ...conditions.map((condition) => condition.text)].every((text) => sharedStems(text, said, known) < 2);
}

// Haggling over the number does not show what is behind the objection, and "vejo que" is how an attendant talks.
const WEAK_IDEA = /^(?:vejo|vi|percebi|percebo|entendi|entendo) que\b|\bquanto (?:voce )?(?:quer|queria|gostaria|pode|poderia|estaria|pretend\w+)\b|\bqual (?:e |seria )?(?:o |a |uma )?(?:valor|faixa|preco|prazo|limite)\b/;
// The seller asks about the purchase, never about the lead's money, plans or home.
const PRIVATE_IDEA = /\b(?:(?:seu|fluxo de) caixa(?! de)|caixa (?:da empresa|(?:este|neste|deste) mes)|suas contas|despesas?|gastos?|dividas?|salario|agenda|familia)\b/;
export function ideaIsUseful(idea: string, negotiation: Parameters<typeof hintIsFair>[1]): boolean {
  const written = normalizePedagogyText(idea);
  return !WEAK_IDEA.test(written) && !PRIVATE_IDEA.test(written) && hintIsFair(idea, negotiation);
}

export function objectionTopic(objection: string): ObjectionTopic {
  const subject = normalizeExcerpt(objection);
  return OBJECTION_TOPICS.find(({ about }) => about.test(subject))?.topic ?? "general";
}

const IDEA_DAYS = /\d+ (?:dias(?: úteis)?|horas?|semanas?)/i;

// The seed says where to start, so two matches about the same objection bring different ideas. The ones that touch the hidden reason stay out.
export function caseIdeas(negotiation: Omit<NegotiationCase, "hints" | "answerId">, seed: string): NegotiationCase["hints"] {
  const { offer, objection } = negotiation;
  const price = formatPrice(offer.price).replace(/,00$/, "");
  const days = offer.delivery?.match(IDEA_DAYS)?.[0] ?? "esse tempo todo";
  const written = NEGOTIATION_IDEAS[objectionTopic(objection)];
  const drawn = (stage: keyof NegotiationCase["hints"]) => {
    const lines = written[stage].map((idea) => idea.replace("{valor}", price).replace("{prazo}", days));
    const start = Math.abs(stableHash(`${seed}:${stage}`)) % lines.length;
    const ordered = [...lines.slice(start), ...lines.slice(0, start)];
    const useful = ordered.filter((idea) => ideaIsUseful(idea, negotiation));
    return (useful.length ? useful : ordered).slice(0, IDEAS_PER_REPLY).join("\n");
  };
  return { acknowledge: drawn("acknowledge"), reason: drawn("reason") };
}

// The voice the AI should have, in a line about another subject than the objection of the case.
export function openingExample(objection: string, disc: DiSCProfile): string {
  const aboutDelivery = isAboutDelivery(objection) || /prazo|demora/i.test(objection);
  return NEGOTIATION_OPENING_EXAMPLES[aboutDelivery ? "price" : "delivery"][disc];
}

// The lead opens with a complaint. Asking for more instalments right away says what would solve it, and leaves nothing to find out.
const ASKS_INSTEAD = /\?|\b(?:gostaria de saber|seria possivel|tem como|consegue\w*|poderia\w*)\b/;

// "Preciso de garantia estendida" gives the answer away, and may ask for something the company does not have.
const ASKS_FOR_CONDITION = /\b(?:precis\w+|quer(?:o|ia|emos|iamos)|exijo|gostaria)\b(?:\W+\w+){0,3}?\W+(?:garantias?|parcel\w*|descontos?|trocas?|devoluc\w*|suporte|fretes?|assistencia|entregas?)\b/;

// A case is playable when one condition answers it and nothing the player reads before asking tells the reason.
export function negotiationIsPlayable(negotiation: Omit<NegotiationCase, "hints">, opening: string, recentOpenings: string[]): boolean {
  const { conditions, answerId, sign, routine, reason, closing } = negotiation;
  if (new Set(conditions.map((condition) => normalizeExcerpt(condition.text))).size !== conditions.length) return false;
  if (conditions.length < NEGOTIATION_CONDITIONS.min || !conditions.some((condition) => condition.id === answerId)) return false;
  if (conditions.some((condition) => !/^[\p{L}\d]/u.test(condition.text) || /\bc\d:/.test(condition.text))) return false;
  if ([sign, routine].some((text) => tellsFact(new Set(stemsOf(text)), reason))) return false;
  if (ASKS_FOR_CONDITION.test(normalizePedagogyText(reason))) return false;
  if (Object.values(closing).some((line) => line.includes("?"))) return false;
  if (ASKS_INSTEAD.test(normalizePedagogyText(opening))) return false;
  return openingIsFair(negotiation, opening, recentOpenings);
}

// Rounded to two significant digits, as a price reads, and never outside the range.
export function drawOfferPrice({ seed, averageTicket }: { seed: string; averageTicket: number }): number | null {
  if (averageTicket <= 0) return null;
  const low = averageTicket * (1 - BUDGET_TICKET_SPREAD);
  const high = averageTicket * (1 + BUDGET_TICKET_SPREAD);
  const drawn = low + ((Math.abs(stableHash(`${seed}:price`)) % 1_000) / 999) * (high - low);
  const step = Math.max(1, 10 ** (Math.floor(Math.log10(drawn)) - 1));
  const rounded = Math.round(drawn / step) * step;
  if (rounded > high) return Math.floor(high / step) * step;
  return rounded < low ? Math.ceil(low / step) * step : rounded;
}

// The label the offer shows before the term is not repeated in it: "Entrega: em até 5 dias úteis".
export function offerTerm(text: string, label: "pagamento" | "entrega"): string {
  const repeated = new RegExp(`^${label}s?\\s*:?\\s+(?!(?:e|ou)\\b)`, "i");
  return text.trim().replace(repeated, "").replace(/^\p{Lu}(?!\p{Lu})/u, (letter) => letter.toLowerCase());
}

// The answer is something the lead has not read yet. When the whole panel is in the offer, any of them may answer.
export function unreadConditions(conditions: OfferCondition[], offer: Omit<NegotiationOffer, "product">): OfferCondition[] {
  const unread = conditions.filter(({ text }) => !repeatsOffer(text, offer));
  return unread.length ? unread : conditions;
}

// The offer opens with common terms, always worse than the registered ones, which are the room the seller has to negotiate. When the
// offer carried the registered terms themselves, nothing was left to answer with. A subject the company did not register stays out.
const COMMON_DAYS = [{ upTo: 2, days: 7 }, { upTo: 5, days: 10 }, { upTo: 10, days: 20 }, { upTo: 20, days: 30 }];
const DAYS_WITHOUT_NUMBER = 10;
const DAYS_OF_SPAN = { hora: 1 / 24, mes: 30 } as const;

function registeredDays(delivering: string[]): number {
  const registered = delivering.flatMap((text) => {
    const weeks = /\bsemanas?\b/i.test(text) ? 7 : 0;
    return figuresOf(text).flatMap(({ amount, span }) => (span ? amount * DAYS_OF_SPAN[span] : weeks ? amount * weeks : []));
  });
  return Math.max(...registered, 0);
}

function startingDelivery(delivering: string[]): string | undefined {
  if (!delivering.length) return undefined;
  const longest = registeredDays(delivering);
  const days = longest === 0 ? DAYS_WITHOUT_NUMBER : COMMON_DAYS.find(({ upTo }) => longest <= upTo)?.days ?? Math.ceil((longest * 1.5) / 10) * 10;
  return `${delivering.some((text) => /\binici|\bcome[cç]/i.test(text)) ? "início " : ""}em até ${days} dias úteis`;
}

function startingPayment(paying: string[]): string | undefined {
  if (!paying.length) return undefined;
  const instalments = Math.max(0, ...paying.filter((text) => INSTALMENTS.test(normalizePedagogyText(text))).flatMap((text) => figuresOf(text).filter(({ span }) => !span).map(({ raw }) => raw)));
  if (instalments < 4) return "à vista, no Pix ou no cartão";
  return `à vista ou em até ${instalments < 6 ? 2 : 3} vezes no cartão`;
}

const KINDS: ReadonlyArray<{ kind: ConditionKind; about: (text: string) => boolean }> = [
  { kind: "warranty", about: (text) => /\bgarantia/.test(text) },
  { kind: "exchange", about: (text) => /\btroca|\bdevol|\barrepend|\bde volta\b/.test(text) },
  { kind: "support", about: (text) => /\bsuporte|\bassistencia|\batendimento|\bresposta/.test(text) },
  { kind: "discount", about: (text) => /\bdesconto/.test(text) },
  { kind: "instalments", about: (text) => isAboutPaying(text) && INSTALMENTS.test(text) },
  // Free delivery is good news, but it does not arrive sooner.
  { kind: "delivery", about: (text) => isAboutDelivery(text) && figuresOf(text).length > 0 },
];
export const conditionKind = (text: string): ConditionKind => KINDS.find(({ about }) => about(normalizePedagogyText(text)))?.kind ?? "other";

const DATES = [{ upTo: 2, date: "o fim desta semana" }, { upTo: 5, date: "a semana que vem" }, { upTo: 10, date: "daqui a duas semanas" }];

function drawStory(answer: string, topic: ObjectionTopic, literal: boolean, seed: string): NegotiationStory | null {
  const kind = conditionKind(answer);
  if (kind === "other") return null;
  const stories = NEGOTIATION_STORIES[kind];
  const { sign, reason } = stories[Math.abs(stableHash(`${seed}:story`)) % stories.length];
  const date = DATES.find(({ upTo }) => registeredDays([answer]) <= upTo)?.date ?? "o fim do mês que vem";
  return { sign, reason: [reason.replace("{data}", date), literal ? "" : STORY_BRIDGES[topic]].filter(Boolean).join(" ") };
}

export type DrawnConditions = { conditions: OfferCondition[]; preferredId: string; literal: boolean; story: NegotiationStory | null } & Pick<NegotiationOffer, "payment" | "delivery">;

// A true objection is answered by a condition about it, and one that hides something else, by a condition that can stand behind it. The one
// that should answer changes at each win; the others and the order on the panel change at each match.
export function drawConditions(input: {
  seed: string; journey: Pick<UserJourney, "id" | "consecutiveSimulationWins">; registered: string[]; objection: string; literal: boolean;
}): DrawnConditions | null {
  const registered = [...new Set(input.registered)];
  if (registered.length < NEGOTIATION_CONDITIONS.min) return null;
  const topic = objectionTopic(input.objection);
  const kindOf = new Map(registered.map((text) => [text, conditionKind(text)]));
  const among = (kinds: readonly ConditionKind[]) => { const wanted = new Set(kinds); return registered.filter((text) => wanted.has(kindOf.get(text)!)); };
  const direct = among(DIRECT_KINDS[topic]);
  const hidden = among(HIDDEN_KINDS[topic]);
  const literal = direct.length > 0 && (input.literal || !hidden.length);
  const answers = literal ? direct : hidden.length ? hidden : registered;
  const preferred = drawPainPoint({ journey: input.journey, painPoints: answers });
  const shuffled = (texts: string[], salt: string) => texts
    .map((text) => ({ text, order: stableHash(`${input.seed}:${salt}:${text}`) }))
    .toSorted((left, right) => left.order - right.order).map((item) => item.text);
  // Two warranties would both be right: the ones of the same kind come last, and only to complete the panel.
  const rest = shuffled(registered.filter((text) => text !== preferred), "others");
  const twin = (text: string) => kindOf.get(text) !== "other" && kindOf.get(text) === kindOf.get(preferred);
  const distinct = rest.filter((text) => !twin(text)).slice(0, NEGOTIATION_CONDITIONS.max - 1);
  const others = [...distinct, ...rest.filter(twin).slice(0, Math.max(0, NEGOTIATION_CONDITIONS.min - 1 - distinct.length))];
  const conditions = shuffled([preferred, ...others], "panel").map((text, index) => ({ id: `c${index + 1}`, text }));
  return {
    conditions, preferredId: conditions.find((condition) => condition.text === preferred)!.id, literal, story: drawStory(preferred, topic, literal, input.seed),
    payment: startingPayment(registered.filter(isAboutPaying)),
    delivery: startingDelivery(registered.filter((text) => isAboutDelivery(text) && !isAboutPaying(text))),
  };
}
