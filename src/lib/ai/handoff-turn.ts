import "server-only";
import { z } from "zod";
import { AI_MISTAKE_CHECK_TIMEOUT_MS, NEGOTIATION_LEAD_TEMPERATURE, REPORT_JUDGE_DEADLINE_MS } from "@/constants/ai";
import { MEETING_REPLIES } from "@/constants/handoff";
import { LEVEL_COMPLETION_FEEDBACK, MIN_DIAGNOSIS_SUPPORTS } from "@/constants/pedagogy";
import { buildHandoffReplyPrompt, buildInventedCheckPrompt, buildReportJudgePrompt } from "@/helpers/ai/handoff-prompts";
import { levelTwoEvaluation } from "@/helpers/game/diagnosis-evaluation";
import { reviewDiagnosis } from "@/helpers/game/diagnosis-review";
import { bookSlot, findSlot, recordReport } from "@/helpers/game/handoff";
import { handoffReplyIsFair, reserveHandoffReply, withPurchaseAnswers } from "@/helpers/game/handoff-chat";
import { reviewCrm, reviewReport, unsaidClaims } from "@/helpers/game/handoff-review";
import { includesText, spokenText } from "@/helpers/game/lead-case";
import { NO_AI_MODEL, NO_AI_USAGE } from "@/helpers/game/opportunity-reserve";
import { finishedReplyText, leadReplySchema } from "@/lib/ai/diagnosis";
import { classifyMessage, classifyQuickly, streamFirstLeadReply } from "@/lib/ai/lead-conversation";
import { replyAdmitter, type LevelTwoTurnInput, type LevelTwoTurnOptions } from "@/lib/ai/level-two-turn";
import { getJudgeAiModels } from "@/lib/ai/model";
import { modelsFailed } from "@/lib/ai/negotiation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";
import type { DiagnosisReview, HandoffProgress, SaleTurnFacts, ToldClue } from "@/types/pedagogy";

// The last moment of level five. `history` is the whole conversation: the report is about all of it.
type HandoffTurnInput = Omit<LevelTwoTurnInput, "progress"> & { input: SimulationInput };
export type HandoffCriterion = "crm-consistent" | "handoff-complete" | "meeting-agreed";
type HandoffTurn = { evaluation: SimulationEvaluation; facts: Partial<SaleTurnFacts>; proved: HandoffCriterion[]; handoff?: HandoffProgress };

type Said = Pick<SimulationEvaluation, "leadReplyText"> & { closingText?: string; feedback?: string; failureCodes?: string[]; model?: string; usage?: AiAttemptUsage };
const NO_OUTCOME = { gameOver: false, levelCompleted: false, simulationWin: false };

// Whether the match ended is for the sale to say.
const evaluationOf = ({ journey, phase }: HandoffTurnInput, { model = NO_AI_MODEL, usage = NO_AI_USAGE, feedback = "", failureCodes = [], ...said }: Said) =>
  levelTwoEvaluation({ journey, phase, levelId: 5 }, { ...said, feedback, failureCodes, evidenceIds: [], outcome: NO_OUTCOME, modelUsed: model, usage });
// A message or a report the AI should have read. The buttons call none, so they do not say that it failed.
const orFailed = (evaluation: SimulationEvaluation): SimulationEvaluation =>
  evaluation.modelUsed === NO_AI_MODEL ? { ...evaluation, aiFallbackReason: "live-ai-provider-or-schema-error" } : evaluation;

function noteReserve(error: unknown, signal: AbortSignal | undefined) {
  if (!modelsFailed(error, signal)) throw error;
  console.error("Handoff reserve used.", { errorName: error instanceof Error ? error.name : typeof error });
}

// The conclusion must quote the report; otherwise the judgement is refused and the next model judges it.
const judgementSchema = (report: string) => z
  .object({
    conclusionQuote: z.string(),
    conclusion: z.enum(["matches", "differs", "absent"]),
    supports: z.array(z.object({ diagnosisQuote: z.string(), leadQuote: z.string() }).strict()).max(MIN_DIAGNOSIS_SUPPORTS * 5),
    invented: z.array(z.string()).max(5),
  })
  .strict()
  .refine(({ conclusion, conclusionQuote }) => conclusion === "absent" || includesText(report, conclusionQuote));
const secondReadingSchema = z.object({ why: z.string(), confirmed: z.boolean() }).strict();

// One claim refuses the report, so the reading stops at the first one confirmed. With no second reading, nothing is held against the seller.
async function confirmedClaim(claims: string[], { scenario, history, message, sessionId }: HandoffTurnInput, options: LevelTwoTurnOptions): Promise<string[]> {
  try {
    for (const claim of claims) {
      const { confirmed } = await classifyQuickly({ schema: secondReadingSchema, sessionId, timeoutMs: AI_MISTAKE_CHECK_TIMEOUT_MS, temperature: 0, ...buildInventedCheckPrompt({ claim, scenario, history, report: message }) },
        { actor: options.actor, admit: options.admitIdeas, models: getJudgeAiModels() });
      if (confirmed) return [claim];
    }
  } catch (error) {
    if (options.abortSignal?.aborted) throw error;
    console.error("Invented fact was not read again, so it does not count.", { errorName: error instanceof Error ? error.name : typeof error });
  }
  return [];
}

type JudgedReport = { diagnosis: DiagnosisReview | null; model?: string; usage?: AiAttemptUsage };

// The AI points at excerpts and the server proves them. With no model, the checks of the server decide alone.
async function judgeReport(turn: HandoffTurnInput, leadTexts: string[], options: LevelTwoTurnOptions): Promise<JudgedReport> {
  const { scenario, history, message: report, sessionId, input } = turn;
  const { leadCase } = scenario;
  if (!leadCase) throw new Error("Sale case is missing");
  try {
    const { intents, usage, model } = await classifyMessage({ schema: judgementSchema(report), sessionId, ...buildReportJudgePrompt({ scenario, history, report }) },
      { actor: options.actor, preadmitted: options.preadmitted, admitFallback: options.admitFallback, abortSignal: options.abortSignal, models: getJudgeAiModels(), deadlineMs: REPORT_JUDGE_DEADLINE_MS });
    const invented = await confirmedClaim(unsaidClaims(intents.invented, { report, scenario, leadTexts }), turn, options);
    // The report also tells why the lead almost did not buy, so what it said about that is a proof too.
    const told: ToldClue[] = [...input.diagnosis?.toldClues ?? [], ...Object.entries(input.negotiation?.told ?? {}).map(([clueId, { quote }]) => ({ clueId, quote }))];
    const diagnosis = reviewDiagnosis({ judgement: { ...intents, invented, comment: "" }, diagnosis: report, need: leadCase.need, opening: "", leadReplies: leadTexts, clues: leadCase.clues, told });
    return { diagnosis, model, usage };
  } catch (error) {
    noteReserve(error, options.abortSignal);
    return { diagnosis: null };
  }
}

// The report is not a message of the chat: only the line that says when the lead can meet is.
async function sendReport(turn: HandoffTurnInput, options: LevelTwoTurnOptions): Promise<HandoffTurn> {
  const { scenario, history, message, phase, input } = turn;
  const { negotiation, sale } = scenario;
  if (!negotiation || !sale?.meeting) throw new Error("Meeting is missing");
  const leadTexts = history.filter(({ role }) => role === "assistant").map(({ content }) => content);
  const crm = reviewCrm({ crm: input.crmState ?? {}, scenario, leadTexts });
  const { diagnosis, ...judge } = await judgeReport(turn, leadTexts, options);
  const review = reviewReport({ report: message, crm, scenario, diagnosis, leadTexts });
  const { handoff, lost } = recordReport(input.handoff, { text: message, crm, review, phase });
  const { approved, notice } = review;
  const { availability } = sale.meeting;
  return {
    evaluation: orFailed(evaluationOf(turn, {
      ...judge, leadReplyText: notice ?? availability, feedback: notice ?? "", closingText: approved ? availability : undefined, failureCodes: approved ? [] : ["handoff:report-refused"],
    })),
    // An approved report never has a wrong field.
    handoff, facts: { report: { approved, lost } }, proved: approved ? ["crm-consistent", "handoff-complete"] : [],
  };
}

const replySchema = leadReplySchema.omit({ toldClues: true });

// No limit of messages: the seller asks for what is missing in the notes.
async function answerSeller(turn: HandoffTurnInput, options: LevelTwoTurnOptions): Promise<HandoffTurn> {
  const { scenario, history, message, sessionId, personaContext } = turn;
  const onPartial: LevelTwoTurnOptions["onPartial"] = ({ leadReplyText = "" }) => options.onPartial?.({ leadReplyText: spokenText(leadReplyText) });
  const replyOptions = {
    actor: options.actor, abortSignal: options.abortSignal, personaContext, revealedFactIds: [], temperature: NEGOTIATION_LEAD_TEMPERATURE, onPartial,
    inSale: true, reservedModel: options.preadmitted?.model, admitReply: replyAdmitter(options),
  };
  const said: Said = await streamFirstLeadReply(replySchema, sessionId, replyOptions, buildHandoffReplyPrompt({ persona: personaContext, scenario, history, message }), ({ model, usage, ...written }) => {
    const reply = finishedReplyText(written.leadReplyText);
    if (!handoffReplyIsFair(reply, { message, history, scenario })) throw new Error("Lead reply leaves the case");
    return { leadReplyText: withPurchaseAnswers(reply, message, scenario), model, usage };
  }).catch((error) => {
    noteReserve(error, options.abortSignal);
    return { leadReplyText: reserveHandoffReply(message, scenario, personaContext.persona.disc) };
  });
  return { evaluation: orFailed(evaluationOf(turn, said)), facts: {}, proved: [] };
}

export const playHandoff = (turn: HandoffTurnInput, options: LevelTwoTurnOptions): Promise<HandoffTurn> =>
  (turn.kind === "diagnosis" ? sendReport : answerSeller)(turn, options);

// A button, with no AI: the action has already refused a message that names no time of the list.
export async function bookMeeting(turn: HandoffTurnInput): Promise<HandoffTurn> {
  const { scenario, message, input, personaContext } = turn;
  const slot = findSlot(message, scenario.sale?.meeting?.slots ?? []);
  if (!slot) throw new Error("Meeting time is not in the list");
  const reply = MEETING_REPLIES[personaContext.persona.disc];
  return {
    evaluation: evaluationOf(turn, slot.fits ? { leadReplyText: reply.fits, feedback: LEVEL_COMPLETION_FEEDBACK[5] } : { leadReplyText: reply.busy }),
    handoff: bookSlot(input.handoff, slot), facts: { slotFits: slot.fits }, proved: slot.fits ? ["meeting-agreed"] : [],
  };
}
