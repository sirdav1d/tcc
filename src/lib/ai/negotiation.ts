import "server-only";
import { z } from "zod";
import { AI_IDEAS_TEMPERATURE, AI_IDEAS_TIMEOUT_MS, AI_MISTAKE_CHECK_TIMEOUT_MS, LEAD_CASE_MAX_OUTPUT_TOKENS, NEGOTIATION_LEAD_TEMPERATURE } from "@/constants/ai";
import { CONVINCED_MAX_WORDS, LEAD_ASKS_BACK, LEAD_IS_CONVINCED, NEGOTIATION_CONDITIONS } from "@/constants/pedagogy";
import {
  buildMistakeCheckPrompt, buildNegotiationCaseCheckPrompt, buildNegotiationCasePrompt, buildNegotiationIdeasPrompt, buildNegotiationReadingPrompt, buildNegotiationReplyPrompt, type NegotiationCaseRequest,
} from "@/helpers/ai/negotiation-prompts";
import { COMMON_STEMS, MISSING_ACCENT, sharedStems, spokenText, stemsOf, usefulIdeas } from "@/helpers/game/lead-case";
import { caseIdeas, ideaIsUseful, negotiationIsPlayable, offerTerm, openingExample, unreadConditions } from "@/helpers/game/negotiation-case";
import { ideaLines } from "@/helpers/game/level-three-progress";
import { normalizePedagogyText } from "@/helpers/game/pedagogy-crm";
import { decideTurn, repeatsOffer, settleTurn, toldFact, unlistedFigure, withoutMistake, withoutWrongOffer } from "@/helpers/game/negotiation-turn";
import { finishedReplyText, ideasSchema, leadReplySchema } from "@/lib/ai/diagnosis";
import { caseDeadline, classifyMessage, classifyQuickly, firstModelThatSucceeds, streamFirstLeadReply, streamLeadText, type ClassifyOptions, type ReplyOptions } from "@/lib/ai/lead-conversation";
import { getJudgeAiModels, getLiveAiModels } from "@/lib/ai/model";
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
};
type NegotiateResult = {
  leadReplyText: string; closingText?: string; decision: NegotiationDecision; progress: NegotiationProgress;
  usage: AiAttemptUsage; model: string; judgeModel: string;
};

const mistakeCheckSchema = z.object({ why: z.string(), confirmed: z.boolean() }).strict();
type JudgeInput = Pick<NegotiateInput, "negotiation" | "progress" | "history" | "message" | "phase" | "sessionId">;
type JudgeOptions = ClassifyOptions & Pick<ReplyOptions, "admitReply">;

async function readAgain(mistake: NegotiationMistake, input: JudgeInput, options: JudgeOptions): Promise<"confirmed" | "refuted" | "unread"> {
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
async function confirmedDecision(input: JudgeInput, first: NegotiationReading, options: JudgeOptions): Promise<NegotiationDecision> {
  let reading = first;
  const cited = new Set<string>();
  const heard = input.history.filter(({ role }) => role === "assistant").map(({ content }) => content).join("\n");
  for (;;) {
    const decision = decideTurn({ negotiation: input.negotiation, progress: input.progress, reading, message: input.message, phase: input.phase, cited, heard });
    const { mistake } = decision;
    const verdict = mistake && await readAgain(mistake, input, options);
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
  const { intents, model } = await classifyMessage({ schema: readingSchema, sessionId, ...buildNegotiationReadingPrompt(input) }, { ...options, models: getJudgeAiModels() });
  return { decision: await confirmedDecision(input, toReading(intents), options), reading: intents, judgeModel: model };
}

// A third model would only make the player wait longer.
const MAX_REFUSED_REPLIES = 2;
const wordsOf = (text: string) => normalizePedagogyText(text).replace(/[^a-z0-9]+/g, " ").trim();
// "Preciso da garantia, ou trava a operação" after "Preciso de garantia, senão trava a operação" is the same line to whoever reads it.
const SAME_LINE_SHARE = 0.75;
function saysTheSame(reply: string, line: string): boolean {
  const [own, other] = [reply, line].map((text) => new Set(stemsOf(text).filter((stem) => !COMMON_STEMS.has(stem))));
  const shorter = Math.min(own.size, other.size);
  return shorter > 2 && sharedStems(reply, other) >= shorter * SAME_LINE_SHARE;
}
type LeadReply = { leadReplyText: string; toldQuote: string | null; usage: AiAttemptUsage; model: string };

// A good question always gets its fact: when the AI tells another story, the lead says the line of the case, which is written in its own words.
// A line the lead already said, which the AI copies from the history, is refused, and the next model answers. When the next one does it too,
// or fails, the first refused reply stays, because the player must never be left without one.
async function streamFairReply(input: NegotiateInput, release: NegotiationDecision["release"], options: ReplyOptions, request: { system: string; prompt: string }, disc: DiSCProfile) {
  const { negotiation } = input;
  const said = input.history.filter(({ role }) => role === "assistant").map(({ content }) => content);
  const spoken = new Set(said.map(wordsOf));
  const refused: LeadReply[] = [];
  const asksBack = LEAD_ASKS_BACK[disc];
  const lastResort = (reply: LeadReply): LeadReply => (input.progress.told.reason && !spoken.has(wordsOf(asksBack)) ? { ...reply, leadReplyText: asksBack } : reply);
  try {
    return await streamFirstLeadReply(leadReplySchema, input.sessionId, options, request, (written) => {
      const leadReplyText = finishedReplyText(written.leadReplyText);
      const toldQuote = toldFact({ negotiation, release, reported: written.toldClues, reply: leadReplyText });
      if (release && !toldQuote) return { ...written, leadReplyText: negotiation[release], toldQuote: negotiation[release] };
      const reply = { ...written, leadReplyText, toldQuote };
      if (!spoken.has(wordsOf(leadReplyText)) && (toldQuote || !said.some((line) => saysTheSame(leadReplyText, line)))) return reply;
      refused.push(reply);
      if (refused.length === MAX_REFUSED_REPLIES) return lastResort(refused[0]);
      throw new Error("Lead reply was already said");
    });
  } catch (error) {
    if (!refused.length || options.abortSignal?.aborted) throw error;
    return lastResort(refused[0]);
  }
}

const soundsConvinced = (text: string) => text.trim().split(/\s+/).length <= CONVINCED_MAX_WORDS && !/\?|\b(?:mas|porem|so que|nao adianta)\b/.test(normalizePedagogyText(text));

// The message is judged before the lead answers: what the lead may tell depends on the verdict.
export async function negotiate(input: NegotiateInput, options: ClassifyOptions & Omit<ReplyOptions, "revealedFactIds">): Promise<NegotiateResult> {
  const { negotiation, progress } = input;
  const { decision, judgeModel } = await judgeMessage(input, options);
  const onPartial: ReplyOptions["onPartial"] = ({ leadReplyText = "" }) => options.onPartial?.({ leadReplyText: spokenText(leadReplyText) });
  const request = buildNegotiationReplyPrompt({ ...input, decision, persona: options.personaContext });
  const answered = await streamFairReply(input, decision.release, { ...options, onPartial, revealedFactIds: [], temperature: NEGOTIATION_LEAD_TEMPERATURE }, request, options.personaContext.persona.disc);
  const reply = decision.outcome === "won" && !soundsConvinced(answered.leadReplyText) ? { ...answered, leadReplyText: LEAD_IS_CONVINCED[options.personaContext.persona.disc] } : answered;
  return {
    leadReplyText: reply.leadReplyText, decision, usage: reply.usage, model: reply.model, judgeModel,
    closingText: decision.outcome === "active" ? undefined : negotiation.closing[decision.outcome],
    progress: settleTurn({ negotiation, progress, decision, toldQuote: reply.toldQuote, leadName: input.leadName, phase: input.phase }),
  };
}

const ABOUT_DISCOUNT = /\bdescontos?\b/;

// Choosing the condition is what the level assesses, so there are no ideas once the reason is known.
export async function suggestNegotiationLines(
  input: { negotiation: NegotiationCase; progress: NegotiationProgress; market: string; history: SimulationHistoryMessage[]; sessionId: string },
  options: { actor?: CurrentActor; admit: (model: string) => Promise<AiTurnAdmission> },
): Promise<string[]> {
  const { negotiation, progress, market, history, sessionId } = input;
  if (progress.told.reason) return [];
  const asked = history.filter((item) => item.role === "user").map((item) => item.content);
  // The case's own ideas complete the ones about the last reply, or the seller would have none to swap for.
  const useful = (written: string[]) => usefulIdeas([...written.filter((message) => ideaIsUseful(message, negotiation)), ...ideaLines(negotiation.hints[progress.acknowledged ? "reason" : "acknowledge"])],
    { need: negotiation.reason, asked, refused: ABOUT_DISCOUNT });
  const request = buildNegotiationIdeasPrompt({ market, offer: negotiation.offer, acknowledged: progress.acknowledged !== null, history });
  const written = await classifyQuickly({ schema: ideasSchema, sessionId, timeoutMs: AI_IDEAS_TIMEOUT_MS, temperature: AI_IDEAS_TEMPERATURE, ...request }, options);
  return useful(written.options.map((option) => option.message));
}
