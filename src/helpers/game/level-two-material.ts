import { LEVEL_THREE_SITUATION_IDS } from "@/constants/level-three-material";
import { LEVEL_TWO_SITUATION_IDS } from "@/constants/level-two-material";
import { NEGOTIATION_CONDITIONS } from "@/constants/pedagogy";
import { WARMUPS } from "@/constants/warmups";
import { COMMON_STEMS, normalizeExcerpt, sharedStems, stemsOf } from "@/helpers/game/lead-case";
import { lowerInitial } from "@/helpers/game/level-one-progress";
import { normalizePedagogyText } from "@/helpers/game/pedagogy-crm";
import type { LevelThreeAnswerContent, LevelThreeMaterialContent, LevelTwoMaterialContent, LevelTwoMaterialView, MaterialLevelId } from "@/types/level-two-material";
import type { WarmupQuestion } from "@/types/warmup";

type CompanyTexts = { leadQuote: string; situation?: string; options: Record<string, string> };

// Without company material, the generic warmup keeps the same ids and roles.
export function buildLevelTwoMaterialView(content: LevelTwoMaterialContent | null): LevelTwoMaterialView {
  if (!content) return { levelId: 2, source: "generic", questions: WARMUPS[2] };
  return { levelId: 2, source: "company", questions: companyQuestions(2, LEVEL_TWO_SITUATION_IDS, content.situations) };
}

export function buildLevelThreeMaterialView(content: LevelThreeMaterialContent | null): LevelTwoMaterialView {
  if (!content) return { levelId: 3, source: "generic", questions: WARMUPS[3] };
  const { welcome, reason, answer } = content.situations;
  return {
    levelId: 3,
    source: "company",
    questions: companyQuestions(3, LEVEL_THREE_SITUATION_IDS, { welcome, reason, answer: answerTexts(answer) }),
  };
}

export const buildGenericMaterialView = (levelId: MaterialLevelId) => (levelId === 3 ? buildLevelThreeMaterialView(null) : buildLevelTwoMaterialView(null));

// The answer slot shows its two conditions as one situation, so the seller reads what the company offers.
function answerTexts({ leadQuote, conditions: [first, second], options }: LevelThreeAnswerContent): CompanyTexts {
  return { leadQuote, situation: `A empresa oferece duas condições: ${withoutFinalStop(first)}; e ${lowerInitial(withoutFinalStop(second))}.`, options };
}

const withFinalStop = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

const withoutFinalStop = (text: string) => text.replace(/[.!?]+$/, "");

// The company texts take the template's id, prompt and option order, so only the wording changes.
function companyQuestions(levelId: MaterialLevelId, ids: Record<string, string>, texts: Record<string, CompanyTexts>): WarmupQuestion[] {
  return Object.keys(ids).map((slot) => {
    const template = WARMUPS[levelId].find(({ id }) => id === ids[slot])!;
    const { leadQuote, situation, options } = texts[slot];
    return { ...template, leadQuote: withFinalStop(leadQuote), situation: situation ?? template.situation, options: template.options.map(({ id }) => ({ id, label: withFinalStop(options[id]) })) };
  });
}

const OPEN_QUESTION = /^(como|o que|qual|quais|quando|onde|em que)\b/i;

const isOpenQuestion = (text: string) => OPEN_QUESTION.test(text);

export function questionOptionsHold({ usage, confirm, shift }: Record<string, string>): boolean {
  return [usage, confirm, shift].every((option) => option.endsWith("?")) && isOpenQuestion(usage);
}

// The words of a sales manual, which nobody sends on WhatsApp. The model falls back on them even when told not to.
const MANUAL_SPEECH = /\bentendo (?:que|a|o|sua|seu)\b|\bcompreendo\b|\breceio|\bhesita|\badquiri/;
export const soundsSpoken = (lines: string[]): boolean => !lines.some((line) => MANUAL_SPEECH.test(normalizePedagogyText(line)));

// The seller reacts before asking, as people do: "Poxa, o que aconteceu?".
const OPEN_AFTER_REACTION = /(?:^|[.!,]\s+)(?:e\s+|mas\s+)?(?:como|o que|qual|quais|quando|onde|em que)\b[^.!?]*\?$/i;

// The three options are questions, or the form alone would give the answer away, and the right one opens the lead's reason.
export function reasonOptionsHold({ open, features, discount }: Record<string, string>): boolean {
  return [features, discount].every((option) => option.endsWith("?")) && OPEN_AFTER_REACTION.test(open);
}

// Commercial words that many texts share, so they never tell two conditions apart.
const GENERIC_CONDITION_STEMS = new Set([...COMMON_STEMS, ...stemsOf("equipe empresa solução você primeiro contrato cliente dias meses semana anos")]);

// The words only this condition has: an option cites the condition through them.
function distinctiveStems(condition: string, other: string) {
  const shared = new Set(stemsOf(other));
  return new Set(stemsOf(condition).filter((stem) => !shared.has(stem) && !GENERIC_CONDITION_STEMS.has(stem)));
}

const citedConditions = (distinct: Array<Set<string>>, text: string) => distinct.flatMap((stems, index) => (sharedStems(text, stems) > 0 ? [index] : []));

// Which of the two conditions the right answer cites.
export function solvingCondition({ conditions: [first, second], options }: Pick<LevelThreeAnswerContent, "conditions" | "options">): number {
  return citedConditions([distinctiveStems(first, second), distinctiveStems(second, first)], options.solves)[0];
}

// The registered conditions the warmup can use: its texts take no dash, and two ways of paying would both be right. With no pair to
// use, the AI writes the conditions, as it does for a company that registered none.
export function warmupConditions(registered: string[]): string[] {
  const usable = registered.filter((text) => !/[—–]/.test(text));
  return usable.length >= NEGOTIATION_CONDITIONS.min && !usable.every(mentionsPaying) ? usable : [];
}

// From three registered conditions on, the two offered must be copied from that list, so the lead never hears an invented one.
export function registeredConditionsHold(offerConditions: string[], conditions: string[]): boolean {
  if (offerConditions.length < NEGOTIATION_CONDITIONS.min) return true;
  const registered = new Set(offerConditions.map(normalizeExcerpt));
  return conditions.every((text) => registered.has(normalizeExcerpt(text)));
}

const ABOUT_PAYING = /descont|parcel|juros|\ba vista\b|\bpix\b|\bentrada\b|\bvezes\b|\d ?x\b/;
const mentionsPaying = (text: string) => ABOUT_PAYING.test(normalizePedagogyText(text));
// The other payment terms. A company may sell payment machines or business cards, so the words alone are not enough.
const PAYMENT_TERM = /^pagament|\bboletos?\b|\bno cartao\b|\bcart(?:ao|oes) de (?:credito|debito)\b/;
// A service is delivered when it starts.
const ABOUT_DELIVERY = /\bentreg|\bfretes?\b|\benvios?\b|\bretirada (?:em|na|no)\b|\bcheg(?:a|am|ar)\b|\binici(?:o|a|am|ar|amos)\b|\bcomec/;
// "Troca com frete grátis" is about what happens after the purchase, not about the offer's delivery.
const AFTER_SALE = /^(?:garantias?|trocas?|devoluc(?:ao|oes)|suporte|assistencia)\b/;
function isTermAbout(text: string, words: RegExp[]) {
  const normalized = normalizePedagogyText(text);
  return !AFTER_SALE.test(normalized) && words.some((word) => word.test(normalized));
}
export const isAboutPaying = (text: string) => isTermAbout(text, [ABOUT_PAYING, PAYMENT_TERM]);
export const isAboutDelivery = (text: string) => isTermAbout(text, [ABOUT_DELIVERY]);

// The right answer cites one condition, the related wrong one cites the other, and the invented one cites neither.
// Each condition needs a word of its own, or no option could cite it. Two ways of paying less at a time would both be right.
export function answerOptionsHold({ conditions: [first, second], options }: { conditions: string[]; options: Record<string, string> }): boolean {
  const distinct = [distinctiveStems(first, second), distinctiveStems(second, first)];
  const citedBy = (text: string) => citedConditions(distinct, text);
  const solves = citedBy(options.solves);
  const unrelated = citedBy(options.unrelated);
  // An option that is only the name of the condition is not something a seller says.
  const isSpoken = (option: string) => ![first, second].some((condition) => normalizeExcerpt(option) === normalizeExcerpt(condition));
  return distinct.every((stems) => stems.size > 0) && isSpoken(options.solves) && isSpoken(options.unrelated)
    && ![first, second].every(mentionsPaying)
    && solves.length === 1 && unrelated.length === 1 && solves[0] !== unrelated[0]
    && citedBy(options.unlisted).length === 0;
}

// Share of the words of the bare conclusion that the right diagnosis repeats: both must say the same need.
const SAME_NEED_SHARE = 0.6;
const DENIES_THE_FACT = /\b(?:nunca|não|sem)\b.*\b(?:mencion|diss|dit|cont|fala|falou|inform|relat|evid)/i;

// The warmup must not praise a diagnosis the game would refuse: the right one brings the conclusion and two things the lead said.
// The invented one states its fact as true; admitting that the lead never said it would give the answer away.
export function diagnosisOptionsHold({ leadQuote, options }: { leadQuote: string; options: Record<string, string> }): boolean {
  const grounded = new Set(stemsOf(options.grounded));
  const conclusion = new Set(stemsOf(options.conclusion).filter((stem) => !COMMON_STEMS.has(stem)));
  return Object.values(options).every((option) => /\bprecisa\b/i.test(option))
    && !DENIES_THE_FACT.test(options.invented)
    && sharedStems(options.conclusion, grounded, COMMON_STEMS) >= conclusion.size * SAME_NEED_SHARE
    && sharedStems(leadQuote, grounded, new Set([...COMMON_STEMS, ...conclusion])) >= 2;
}

// Stored material is reused only while the company context keeps the version it was generated from.
export function isCurrentLevelTwoMaterial(storedVersion: string, contextVersion: string) {
  return new Date(storedVersion).getTime() === new Date(contextVersion).getTime();
}
