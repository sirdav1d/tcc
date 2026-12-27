import "server-only";
import { z } from "zod";
import { AI_IDEAS_TEMPERATURE, AI_IDEAS_TIMEOUT_MS, LEAD_CASE_MAX_OUTPUT_TOKENS, LEAD_REPLY_MAX_CHARACTERS } from "@/constants/ai";
import { DIAGNOSIS_STAGES, MIN_DIAGNOSIS_SUPPORTS } from "@/constants/pedagogy";
import { buildIdeasPrompt, buildJudgePrompt, buildLeadCasePrompt, buildLeadReplyPrompt, type Company } from "@/helpers/ai/diagnosis-prompts";
import { acceptedClues, caseIsPlayable, includesText, spokenText, usefulIdeas, withoutRepetition } from "@/helpers/game/lead-case";
import { caseDeadline, classifyMessage, classifyQuickly, firstModelThatSucceeds, streamFirstLeadReply, streamLeadText, type ClassifyOptions, type ReplyOptions } from "@/lib/ai/lead-conversation";
import { getJudgeAiModels } from "@/lib/ai/model";
import { leadCaseSchema } from "@/lib/validation/simulation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { SimulationHistoryMessage } from "@/types/domain";
import type { DiagnosisJudgement, LeadCase, LeadClue, PedagogyScenario, ToldClue } from "@/types/pedagogy";
import type { AiTurnAdmission, SimulationPersonaContext } from "@/types/simulation";

export const leadReplySchema = z
  .object({
    // Written first and never shown: the AI answers what it has just read in the seller's message instead of reciting a fact.
    question: z.string().max(300).catch(""),
    leadReplyText: z.string().trim().min(1).max(4_000),
    toldClues: z.array(z.object({ clueId: z.string(), quote: z.string() }).strict()).max(6).catch([]),
  })
  .strict();

export const ideasSchema = z.object({ options: z.array(z.object({ hook: z.string(), message: z.string().trim().min(1).max(240) }).strict()).min(1).max(6) }).strict();

// The conclusion must quote the diagnosis; otherwise the judgement is refused and the next model judges it.
function judgementSchema(diagnosis: string) {
  return z
    .object({
      // Copied first: the AI judges the sentence it has just written, not the whole diagnosis.
      conclusionQuote: z.string(),
      conclusion: z.enum(["matches", "differs", "absent"]),
      supports: z.array(z.object({ diagnosisQuote: z.string(), leadQuote: z.string() }).strict()).max(MIN_DIAGNOSIS_SUPPORTS * 5),
      invented: z.array(z.string()).max(5),
      comment: z.string().trim().min(1).max(600),
    })
    .strict()
    .refine((value) => value.conclusion === "absent" || includesText(diagnosis, value.conclusionQuote));
}

function assembleCase(written: z.output<typeof leadCaseSchema>, requestFits: boolean): LeadCase {
  const { complaint, request, routine, need, reason, closing } = written;
  const clues = DIAGNOSIS_STAGES.flatMap(({ id: stage }) => {
    const { key, extra } = written.clues[stage];
    return [{ ...key, stage, id: `${stage}-1`, decisive: true }, { ...extra, stage, id: `${stage}-2`, decisive: false }];
  });
  return { complaint, request, requestFits, routine, clues, need, reason, closing };
}

export async function generateLeadCase(
  input: { company: Company; pain: string; requestFits: boolean; recentOpenings: string[]; scenario: PedagogyScenario; personaContext: SimulationPersonaContext; sessionId: string },
  options: { actor?: CurrentActor },
): Promise<{ leadCase: LeadCase; openingText: string; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildLeadCasePrompt({ ...input, persona: input.personaContext });
  const assertInTime = caseDeadline();
  return firstModelThatSucceeds(undefined, async (candidate) => {
    assertInTime();
    const written = await streamLeadText(candidate, leadCaseSchema, { actor: options.actor, sessionId: input.sessionId, system, prompt, maxOutputTokens: LEAD_CASE_MAX_OUTPUT_TOKENS });
    const leadCase = assembleCase(written, input.requestFits);
    if ((!input.requestFits && written.requestWouldHelp) || !caseIsPlayable(leadCase, written.leadReplyText, input.recentOpenings, input.company.market)) throw new Error("Lead case cannot be played");
    return { leadCase, openingText: written.leadReplyText, usage: written.usage, model: written.model };
  });
}

// A weaker model sometimes goes on in Russian or Chinese in the middle of a sentence.
const FOREIGN_LETTER = /(?!\p{Script=Latin})\p{L}/u;

// Throws when nothing sayable is left, so the next model answers.
export function finishedReplyText(text: string): string {
  const leadReplyText = withoutRepetition(spokenText(text));
  if (!leadReplyText || FOREIGN_LETTER.test(leadReplyText) || leadReplyText.length > LEAD_REPLY_MAX_CHARACTERS) throw new Error("Lead reply is not a message");
  return leadReplyText;
}

export async function generateLeadReply(
  input: { leadCase: LeadCase; scenario: PedagogyScenario; history: SimulationHistoryMessage[]; message: string; sessionId: string; told?: string[] },
  options: ReplyOptions,
): Promise<{ leadReplyText: string; toldClues: ToldClue[]; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildLeadReplyPrompt({ ...input, persona: options.personaContext });
  const onPartial: ReplyOptions["onPartial"] = ({ leadReplyText = "" }) => options.onPartial?.({ leadReplyText: spokenText(leadReplyText) });
  return streamFirstLeadReply(leadReplySchema, input.sessionId, { ...options, onPartial }, { system, prompt }, (reply) => {
    const leadReplyText = finishedReplyText(reply.leadReplyText);
    return { ...reply, leadReplyText, toldClues: acceptedClues(reply.toldClues, input.leadCase.clues, leadReplyText) };
  });
}

// `history` already ends with the lead's last answer, which the ideas pick up.
export async function suggestQuestions(
  input: { market: string; need: string; pending: LeadClue[]; history: SimulationHistoryMessage[]; sessionId: string },
  options: { actor?: CurrentActor; admit: (model: string) => Promise<AiTurnAdmission> },
): Promise<string[]> {
  const { system, prompt } = buildIdeasPrompt(input);
  const written = await classifyQuickly({ schema: ideasSchema, system, prompt, sessionId: input.sessionId, timeoutMs: AI_IDEAS_TIMEOUT_MS, temperature: AI_IDEAS_TEMPERATURE }, options);
  return usefulIdeas(written.options.map((option) => option.message), { need: input.need, asked: input.history.filter((item) => item.role === "user").map((item) => item.content) });
}

export async function judgeDiagnosis(
  input: { leadCase: LeadCase; history: SimulationHistoryMessage[]; diagnosis: string; sessionId: string },
  options: ClassifyOptions,
): Promise<{ judgement: DiagnosisJudgement; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildJudgePrompt(input);
  const { intents, usage, model } = await classifyMessage({ schema: judgementSchema(input.diagnosis), system, prompt, sessionId: input.sessionId }, { ...options, models: getJudgeAiModels() });
  return { judgement: intents, usage, model };
}
