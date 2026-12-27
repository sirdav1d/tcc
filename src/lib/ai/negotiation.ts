import "server-only";
import { z } from "zod";
import { AI_IDEAS_TEMPERATURE, AI_IDEAS_TIMEOUT_MS, AI_MISTAKE_CHECK_TIMEOUT_MS, LEAD_CASE_MAX_OUTPUT_TOKENS, NEGOTIATION_LEAD_TEMPERATURE } from "@/constants/ai";
import { CONVINCED_MAX_WORDS, LEAD_ASKS_BACK, LEAD_IS_CONVINCED, NEGOTIATION_CONDITIONS } from "@/constants/pedagogy";
import {
  buildMistakeCheckPrompt, buildNegotiationCaseCheckPrompt, buildNegotiationCasePrompt, buildNegotiationIdeasPrompt, buildNegotiationReadingPrompt, buildNegotiationReplyPrompt, type NegotiationCaseRequest,
} from "@/helpers/ai/negotiation-prompts";
import { MISSING_ACCENT, spokenText, usefulIdeas } from "@/helpers/game/lead-case";
import { caseIdeas, ideaIsUseful, negotiationIsPlayable, offerTerm, openingExample, unreadConditions } from "@/helpers/game/negotiation-case";
import { claimsNoHurry, copiesSeller, isNoAnswer, linesOfLead, repeatsLead, saysTheSame, wordsOf } from "@/helpers/game/lead-line";
import { ideaLines } from "@/helpers/game/level-three-progress";
import { deniesPurchase } from "@/helpers/game/opportunity-record";
import { NO_AI_MODEL, NO_AI_USAGE, reserveOfferReading, reserveOfferReply } from "@/helpers/game/opportunity-reserve";
import { toldBeforeOffer } from "@/helpers/ai/level-one-prompts";
import { normalizePedagogyText } from "@/helpers/game/pedagogy-crm";
import { decideTurn, repeatsOffer, settleTurn, toldFact, unlistedFigure, withoutMistake, withoutWrongOffer } from "@/helpers/game/negotiation-turn";
import { finishedReplyText, ideasSchema, leadReplySchema } from "@/lib/ai/diagnosis";
import { caseDeadline, classifyMessage, classifyQuickly, firstModelThatSucceeds, streamFirstLeadReply, streamLeadText, type ClassifyOptions, type ReplyOptions } from "@/lib/ai/lead-conversation";
import { getJudgeAiModels, getLiveAiModels } from "@/lib/ai/model";
import { AiUsageError } from "@/lib/ai/usage-error";
import { negotiationCaseSchema } from "@/lib/validation/simulation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { DiSCProfile, SimulationHistoryMessage } from "@/types/domain";
import type { NegotiationCase, NegotiationDecision, NegotiationMistake, NegotiationProgress, NegotiationReading, PedagogyScenario } from "@/types/pedagogy";
import type { AiTurnAdmission, ArenaPhase, SimulationPersonaContext } from "@/types/simulation";

// Every quote is a string, empty when absent: the server checks each one against the message.
const readingSchema = z
  .object({
    acknowledged: z.string(),
    askedQuote: z.string(),
    asked: z.enum(["none", "open", "on-target"]),
    offered: z.array(z.object({ conditionId: z.string(), quote: z.string() }).strict()).max(NEGOTIATION_CONDITIONS.max * 2),
    // The class comes before each excerpt: asked only for the excerpt, the AI quoted polite disagreement and refused discounts.
    price: z.enum(["none", "talks", "refuses-discount", "offers-discount"]),
    discount: z.string(),
    tone: z.enum(["respectful", "disagrees", "attacks"]),
    confrontation: z.string(),
    promised: z.string(),
  })
  .strict();

// Not a schema transform: the answer goes through the schema twice, in the SDK and here.
function toReading({ price, tone, ...reading }: z.output<typeof readingSchema>): NegotiationReading {
  return { ...reading, discount: price === "offers-discount" ? reading.discount : "", confrontation: tone === "attacks" ? reading.confrontation : "" };
}

export const caseCheckSchema = z
  .object({
    // Written first: the AI says what the lead lacks before it looks at each condition.
    need: z.string(),
    conditions: z.array(z.object({ id: z.string(), solves: z.enum(["fully", "partly", "no"]) }).strict()).max(NEGOTIATION_CONDITIONS.max),
    sameAsObjection: z.boolean(),
  })
  .strict();

type CaseInput = Omit<NegotiationCaseRequest, "persona"> & { personaContext: SimulationPersonaContext; sessionId: string };

// The commonest words of an offer, which the endings above do not catch.
const TERM_WITHOUT_ACCENT = /\b(?:cartao|uteis|credito|debito|gratis|a vista)\b/i;

function assembleCase(written: z.output<typeof negotiationCaseSchema>, { drawn, price, objection }: CaseInput): Omit<NegotiationCase, "literal" | "answerId" | "hints"> {
  const { product, routine, closing } = written;
  const { sign, reason } = drawn?.story ?? written;
  const { payment, delivery } = drawn ?? { payment: offerTerm(written.payment, "pagamento"), delivery: offerTerm(written.delivery, "entrega") };
  if (!drawn && !(payment && delivery)) throw new Error("Negotiation offer has no terms");
  // The player reads these as the seller's own message. The manager's texts stay as they are.
  const shown = [product, written.payment, written.delivery, ...written.conditions.map(({ text }) => text)].join(" ");
  if (MISSING_ACCENT.test(shown) || TERM_WITHOUT_ACCENT.test(shown)) throw new Error("Negotiation offer has no accents");
  const offer = { product, price: price ?? written.price, payment, delivery };
  // An invented condition that only repeats the offer gives the seller nothing to answer with.
  const invented = written.conditions.filter(({ text }) => !repeatsOffer(text, offer));
  return {
    offer, fictional: !drawn, objection, routine, sign, reason, closing,
    conditions: drawn?.conditions ?? invented.map(({ text }, index) => ({ id: `c${index + 1}`, text })),
  };
}

// The whole case is read as a conversation: a sign about another subject, or a complaint the offer gives no reason for, makes no sense to play.
const negotiationCheckSchema = caseCheckSchema.extend({ story: z.enum(["one", "broken"]) });

// The one who writes the case points at the wrong condition too often, so another reading of it decides. A case with two answers is unfair.
async function checkCase(written: ReturnType<typeof assembleCase>, opening: string, input: CaseInput, actor?: CurrentActor) {
  // The written stories were made for their condition, so there is nothing to find out.
  if (input.drawn?.story) return { ...written, literal: input.literal, answerId: input.drawn.preferredId };
  const { intents } = await classifyMessage({ schema: negotiationCheckSchema, sessionId: input.sessionId, ...buildNegotiationCaseCheckPrompt({ ...written, opening }) }, { actor, models: getJudgeAiModels() });
  if (intents.story === "broken") throw new Error("Negotiation case tells more than one story");
  const unread = new Set(unreadConditions(written.conditions, written.offer).map(({ id }) => id));
  const useful = intents.conditions.filter(({ id }) => unread.has(id));
  const full = useful.filter((condition) => condition.solves === "fully");
  // A fear is seldom solved in full: with no full answer, the only condition that helps at all is still the one to find.
  const answers = full.length ? full : useful.filter((condition) => condition.solves === "partly");
  // The draw asks for a hidden reason or a true objection, and a fair case is kept even when it came out as the other one. With invented
  // conditions a true objection always has its answer, so there the draw stands.
  const literal = intents.sameAsObjection || (input.literal && !input.drawn);
  if (answers.length !== 1) throw new Error("Negotiation case has no single answer");
  return { ...written, literal, answerId: answers[0].id };
}

export async function generateNegotiationCase(
  input: CaseInput,
  options: { actor?: CurrentActor },
): Promise<{ negotiation: NegotiationCase; openingText: string; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildNegotiationCasePrompt({ ...input, persona: input.personaContext });
  const models = getLiveAiModels();
  const usedOpenings = [...input.recentOpenings, openingExample(input.objection, input.personaContext.persona.disc)];
  // A refused case is common, and the main model writes better than the ones behind it: it gets a second try.
  const assertInTime = caseDeadline();
  return firstModelThatSucceeds(undefined, async (candidate) => {
    assertInTime();
    const written = await streamLeadText(candidate, negotiationCaseSchema, { actor: options.actor, sessionId: input.sessionId, system, prompt, maxOutputTokens: LEAD_CASE_MAX_OUTPUT_TOKENS, temperature: NEGOTIATION_LEAD_TEMPERATURE });
    const checked = await checkCase(assembleCase(written, input), written.leadReplyText, input, options.actor);
    const negotiation = { ...checked, hints: caseIdeas(checked, input.sessionId) };
    if (!negotiationIsPlayable(negotiation, written.leadReplyText, usedOpenings)) throw new Error("Negotiation case cannot be played");
    return { negotiation, openingText: written.leadReplyText, usage: written.usage, model: written.model };
  }, undefined, [...models.slice(0, 1), ...models]);
}

type NegotiateInput = {
  negotiation: NegotiationCase; scenario: PedagogyScenario; progress: NegotiationProgress; history: SimulationHistoryMessage[];
  message: string; phase: ArenaPhase; leadName: string; sessionId: string;
  // In a sale, everything said since the lead arrived; `history` is only what came after the offer.
  conversation?: SimulationHistoryMessage[];
};
type NegotiateResult = {
  leadReplyText: string; closingText?: string; decision: NegotiationDecision; progress: NegotiationProgress;
  usage: AiAttemptUsage; model: string; judgeModel: string;
};

const mistakeCheckSchema = z.object({ why: z.string(), confirmed: z.boolean() }).strict();
type JudgeInput = Pick<NegotiateInput, "negotiation" | "progress" | "history" | "message" | "phase" | "sessionId" | "conversation"> & Partial<Pick<NegotiateInput, "scenario">>;
type JudgeOptions = ClassifyOptions & Pick<ReplyOptions, "admitReply">;

type SecondReading = "confirmed" | "refuted" | "unread";
async function readAgain(mistake: NegotiationMistake, input: JudgeInput, options: JudgeOptions): Promise<SecondReading> {
  try {
    const request = buildMistakeCheckPrompt({ mistake, negotiation: input.negotiation, message: input.message });
    const verdict = await classifyQuickly({ schema: mistakeCheckSchema, sessionId: input.sessionId, timeoutMs: AI_MISTAKE_CHECK_TIMEOUT_MS, temperature: 0, ...request },
      { actor: options.actor, admit: options.admitReply, models: getJudgeAiModels() });
    return verdict.confirmed ? "confirmed" : "refuted";
  } catch (error) {
    if (options.abortSignal?.aborted) throw error;
    console.error("Mistake check failed, so it is not punished.", { errorName: error instanceof Error ? error.name : typeof error });
    return "unread";
  }
}

// Each mistake is read again on its own before it counts. When the second reading refutes a promise, the offer quoted there is a citation
// of its condition: the numbers were read wrong. Every pass removes an excerpt or cites one, and there are finitely many of both.
async function confirmedDecision(input: JudgeInput, first: NegotiationReading, confirm: (mistake: NegotiationMistake) => Promise<SecondReading>): Promise<NegotiationDecision> {
  let reading = first;
  const cited = new Set<string>();
  // In a sale, the lead told its budget, its date and the problem before the messages of this moment.
  const heard = [...(input.conversation ?? input.history).filter(({ role }) => role === "assistant").map(({ content }) => content), input.scenario ? toldBeforeOffer(input.scenario) : ""].join("\n");
  for (;;) {
    const decision = decideTurn({ negotiation: input.negotiation, progress: input.progress, reading, message: input.message, phase: input.phase, cited, heard });
    const { mistake } = decision;
    const verdict = mistake && await confirm(mistake);
    if (!mistake || verdict === "confirmed") return decision;
    reading = withoutMistake(reading, mistake);
    if (mistake.kind !== "promise") continue;
    if (verdict === "refuted") cited.add(mistake.quote);
    // A promise never ends the match, so a number that is written nowhere warns the seller even without the second reading: silence left the lead repeating itself.
    else if (unlistedFigure(mistake.quote, input.negotiation)) return decision;
    else reading = withoutWrongOffer(reading, mistake.quote, input.negotiation);
  }
}

export async function judgeMessage(input: JudgeInput, options: JudgeOptions) {
  const { sessionId } = input;
  const { intents, model, usage } = await classifyMessage({ schema: readingSchema, sessionId, ...buildNegotiationReadingPrompt(input) }, { ...options, models: getJudgeAiModels(), inSale: Boolean(input.scenario?.sale) });
  return { decision: await confirmedDecision(input, toReading(intents), (mistake) => readAgain(mistake, input, options)), reading: intents, judgeModel: model, usage };
}

// Every model failed. A refused quota and a message the player cancelled are not that: both go on to the player.
export function modelsFailed(error: unknown, signal: AbortSignal | undefined): boolean {
  return !(error instanceof AiUsageError) && !signal?.aborted;
}

// Only a whole sale has a reserve; a negotiation alone still tells the player that the AI is out.
async function orReserve<T>(attempt: Promise<T>, { scenario }: NegotiateInput, { abortSignal }: JudgeOptions, reserve: () => T | Promise<T>): Promise<T> {
  try {
    return await attempt;
  } catch (error) {
    if (!scenario.sale || !modelsFailed(error, abortSignal)) throw error;
    console.error("Offer reserve used.", { errorName: error instanceof Error ? error.name : typeof error });
    return reserve();
  }
}

// A third model would only make the player wait longer.
const MAX_REFUSED_REPLIES = 2;
type LeadReply = { leadReplyText: string; toldQuote: string | null; usage: AiAttemptUsage; model: string };

// A good question always gets its fact: when the AI tells another story, the lead says the line of the case, which is written in its own words.
// A line the lead already said, which the AI copies from the history, is refused, and the next model answers. When the next one does it too,
// or fails, the first refused reply stays, because the player must never be left without one.
async function streamFairReply(input: NegotiateInput, { release, outcome }: NegotiationDecision, options: ReplyOptions, request: { system: string; prompt: string }, disc: DiSCProfile) {
  const { negotiation } = input;
  const inSale = Boolean(input.scenario.sale);
  const said = linesOfLead(input.conversation ?? input.history);
  const spoken = new Set(said.map(wordsOf));
  const refused: LeadReply[] = [];
  const asksBack = LEAD_ASKS_BACK[disc];
  const lastResort = (reply: LeadReply): LeadReply => (input.progress.told.reason && !spoken.has(wordsOf(asksBack)) ? { ...reply, leadReplyText: asksBack } : reply);
  try {
    return await streamFirstLeadReply(leadReplySchema, input.sessionId, { ...options, inSale }, request, (written) => {
      const leadReplyText = finishedReplyText(written.leadReplyText);
      const toldQuote = toldFact({ negotiation, release, reported: written.toldClues, reply: leadReplyText });
      if (release && !toldQuote) return { ...written, leadReplyText: negotiation[release], toldQuote: negotiation[release] };
      const reply = { ...written, leadReplyText, toldQuote };
      if (inSale && (isNoAnswer(leadReplyText, input) || claimsNoHurry(leadReplyText, input.scenario))) throw new Error("Lead reply strays from the case");
      // The line of a lead who was convinced is written, so a copy there needs no other model. Alone, the negotiation has no written lines, and
      // a copy is kept like a repeated line, for when no model says anything else.
      const isCopy = !inSale && outcome !== "won" && copiesSeller(leadReplyText, input);
      const isOld = inSale ? !toldQuote && repeatsLead(leadReplyText, said) : spoken.has(wordsOf(leadReplyText)) || (!toldQuote && said.some((line) => saysTheSame(leadReplyText, line)));
      if (deniesPurchase(leadReplyText, input.scenario, [input.message, ...input.history.map(({ content }) => content)])) throw new Error("Lead reply denies the case");
      if (!isCopy && !isOld) return reply;
      refused.push(reply);
      if (refused.length === MAX_REFUSED_REPLIES) return lastResort(refused[0]);
      throw new Error("Lead reply was already said");
    });
  } catch (error) {
    if (!refused.length || options.abortSignal?.aborted) throw error;
    return lastResort(refused[0]);
  }
}

// Who is convinced neither doubts nor leaves it for later: the next line accepts the offer.
const DOUBTS = /\?|\b(?:mas|porem|so que|nao)\b/;
const PUTS_OFF = /\bvou (?:pensar|avaliar|analisar)\b|\bvou ver(?: (?:aqui|com calma|direitinho|e|se)\b|[.,!]|$)|\bpreciso (?:pensar|ver)\b|\bte (?:falo|aviso|chamo|ligo|retorno|respondo)\b/;
function soundsConvinced(text: string): boolean {
  const said = normalizePedagogyText(text);
  return text.trim().split(/\s+/).length <= CONVINCED_MAX_WORDS && !DOUBTS.test(said) && !PUTS_OFF.test(said);
}

// The message is judged before the lead answers: what the lead may tell depends on the verdict.
export async function negotiate(input: NegotiateInput, options: ClassifyOptions & Omit<ReplyOptions, "revealedFactIds">): Promise<NegotiateResult> {
  const { negotiation, progress } = input;
  const { disc } = options.personaContext.persona;
  const { decision, judgeModel, usage } = await orReserve<Pick<NegotiateResult, "decision" | "judgeModel" | "usage">>(judgeMessage(input, options), input, options, async () => (
    { decision: await confirmedDecision(input, reserveOfferReading(input.message, negotiation), async () => "unread"), judgeModel: NO_AI_MODEL, usage: NO_AI_USAGE }));
  const reserveReply = (spent: Pick<LeadReply, "usage" | "model"> = { usage: NO_AI_USAGE, model: NO_AI_MODEL }): LeadReply => {
    const said = input.history.filter(({ role }) => role === "assistant").map(({ content }) => content);
    return { ...reserveOfferReply({ decision, progress, negotiation, disc, said, attempt: input.scenario.id }), ...spent };
  };
  const onPartial: ReplyOptions["onPartial"] = ({ leadReplyText = "" }) => options.onPartial?.({ leadReplyText: spokenText(leadReplyText) });
  const request = buildNegotiationReplyPrompt({ ...input, decision, persona: options.personaContext });
  // The judge asks every model the lead asks, so when none of them answered it, the player does not wait for the same line again. Whoever was
  // convinced in a sale says a written line, and what the turn spent is the reading.
  const isWritten = judgeModel === NO_AI_MODEL || (input.scenario.sale && decision.outcome === "won");
  const answered = isWritten ? reserveReply({ usage, model: judgeModel })
    : await orReserve<LeadReply>(streamFairReply(input, decision, { ...options, onPartial, revealedFactIds: [], temperature: NEGOTIATION_LEAD_TEMPERATURE }, request, disc), input, options, () => reserveReply());
  const reply = decision.outcome === "won" && (!soundsConvinced(answered.leadReplyText) || copiesSeller(answered.leadReplyText, input)) ? { ...answered, leadReplyText: LEAD_IS_CONVINCED[disc] } : answered;
  return {
    leadReplyText: reply.leadReplyText, decision, usage: reply.usage, model: reply.model, judgeModel,
    closingText: decision.outcome === "active" ? undefined : negotiation.closing[decision.outcome],
    progress: settleTurn({ negotiation, progress, decision, toldQuote: reply.toldQuote, leadName: input.leadName, phase: input.phase }),
  };
}

const ABOUT_DISCOUNT = /\bdescontos?\b/;

// Choosing the condition is what the level assesses, so there are no ideas once the reason is known. The case's own ideas complete the ones
// about the last reply, or the seller would have none to swap for, and stand alone when no AI answers.
export function usefulNegotiationLines({ negotiation, progress, history }: { negotiation: NegotiationCase; progress: NegotiationProgress; history: SimulationHistoryMessage[] }, written: string[] = []): string[] {
  if (progress.told.reason) return [];
  const asked = history.filter((item) => item.role === "user").map((item) => item.content);
  return usefulIdeas([...written.filter((message) => ideaIsUseful(message, negotiation)), ...ideaLines(negotiation.hints[progress.acknowledged ? "reason" : "acknowledge"])],
    { need: negotiation.reason, asked, refused: ABOUT_DISCOUNT });
}

export async function suggestNegotiationLines(
  input: { negotiation: NegotiationCase; progress: NegotiationProgress; market: string; history: SimulationHistoryMessage[]; sessionId: string; told?: string },
  options: { actor?: CurrentActor; admit: (model: string) => Promise<AiTurnAdmission> },
): Promise<string[]> {
  const { negotiation, progress, market, history, sessionId, told } = input;
  if (progress.told.reason) return [];
  const request = buildNegotiationIdeasPrompt({ market, offer: negotiation.offer, acknowledged: progress.acknowledged !== null, history, told });
  const written = await classifyQuickly({ schema: ideasSchema, sessionId, timeoutMs: AI_IDEAS_TIMEOUT_MS, temperature: AI_IDEAS_TEMPERATURE, ...request }, options);
  return usefulNegotiationLines(input, written.options.map((option) => option.message));
}
