import "server-only";
import { z } from "zod";
import { LEAD_CASE_MAX_OUTPUT_TOKENS, LEAD_REPLY_MAX_CHARACTERS } from "@/constants/ai";
import { DIAGNOSIS_STAGES, LEAD_BEFORE_OFFER, MIN_DIAGNOSIS_SUPPORTS } from "@/constants/pedagogy";
import { buildJudgePrompt, buildLeadCasePrompt, buildLeadReplyPrompt, type Company } from "@/helpers/ai/diagnosis-prompts";
import { claimsNoHurry, isNoAnswer, linesOfLead, repeatsLead, wordsOf } from "@/helpers/game/lead-line";
import { deniesPurchase } from "@/helpers/game/opportunity-record";
import { writtenClues } from "@/helpers/game/opportunity-reserve";
import { acceptedClues, caseIsPlayable, completedStages, includesText, requestedStages, sentencesOf, spokenText, stagesOf, stemsOf, tellsLoss, withFairQuestions, withoutLoss, withoutRepetition, withPlainProblem } from "@/helpers/game/lead-case";
import { isOffering } from "@/helpers/game/seller-question";
import { caseDeadline, classifyMessage, firstModelThatSucceeds, RepeatedReply, streamFirstLeadReply, streamLeadText, type ClassifyOptions, type ReplyOptions } from "@/lib/ai/lead-conversation";
import { getJudgeAiModels } from "@/lib/ai/model";
import { leadCaseSchema } from "@/lib/validation/simulation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { DiSCProfile, SimulationHistoryMessage } from "@/types/domain";
import type { DiagnosisJudgement, LeadCase, LeadClue, PedagogyScenario, ToldClue } from "@/types/pedagogy";
import type { SimulationPersonaContext } from "@/types/simulation";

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

function assembleCase(written: z.output<typeof leadCaseSchema>, requestFits: boolean, market: string): LeadCase {
  const { complaint, request, routine, need, reason, closing } = written;
  const clues = DIAGNOSIS_STAGES.flatMap(({ id: stage }) => {
    // A model keeps the brackets of the examples, and writes "Perdei".
    const [key, extra] = [written.clues[stage].key, written.clues[stage].extra].map((clue) =>
      ({ ...clue, fact: clue.fact.replace(/\b([Pp])erdei\b/g, "$1erdi"), question: clue.question.replace(/[[\]]/g, "") }));
    return [{ ...key, stage, id: `${stage}-1`, decisive: true }, { ...extra, stage, id: `${stage}-2`, decisive: false }];
  });
  return { complaint, request, requestFits, routine, clues: withFairQuestions(withPlainProblem(clues), written.leadReplyText, market), need, reason, closing };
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
    // The server says the facts as they are written.
    if (Object.values(written.clues).some(({ key, extra }) => FOREIGN_LETTER.test(`${key.fact} ${extra.fact}`))) throw new Error("Lead case is not in Portuguese");
    const leadCase = assembleCase(written, input.requestFits, input.company.market);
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
  const inSale = Boolean(input.scenario.sale);
  return streamFirstLeadReply(leadReplySchema, input.sessionId, { ...options, onPartial, inSale }, { system, prompt }, (reply) => {
    const leadReplyText = finishedReplyText(reply.leadReplyText);
    const toldClues = acceptedClues(reply.toldClues, input.leadCase.clues, leadReplyText, input.message);
    const said = { ...reply, leadReplyText, toldClues };
    return (inSale ? saleReply : levelTwoReply)(input, said, options.personaContext.persona.disc);
  });
}

type ProblemReply = { leadReplyText: string; toldClues: ToldClue[] };
type ProblemInput = Parameters<typeof generateLeadReply>[0];

// One stage at a time, by the same rules at every level: what the AI told, without the loss it went on to when only the problem was asked, and
// what the lead still owes. That is the main fact of the stage the message asks for, or of the one whose detail it has just told.
function readStages({ message, leadCase: { clues }, told }: ProblemInput, reply: ProblemReply) {
  const before = new Set(told);
  const requested = requestedStages(message, clues, before);
  const holdsLoss = stagesOf(clues).includes("impact") && !completedStages(clues, before).includes("obstacle") && !requested.has("impact");
  const answer = holdsLoss ? withoutLoss(reply.leadReplyText) : reply.leadReplyText;
  const now = countedClues({ clues, before, leadReplyText: answer, told: reply.toldClues.filter(({ quote }) => includesText(answer, quote)) });
  const nowIds = new Set(now.map(({ clueId }) => clueId));
  const stages = new Set([...requested, ...clues.filter(({ id }) => nowIds.has(id)).map(({ stage }) => stage)]);
  const missing = clues.filter(({ id, decisive }) => decisive && !before.has(id));
  const due = missing.filter(({ stage }) => stages.has(stage));
  return { before, requested, answer, now, due, owed: due.filter(({ id }) => !nowIds.has(id)), isMissing: missing.some(({ id }) => !nowIds.has(id)) };
}

const beforeOffer = ({ message }: ProblemInput, { now, owed, isMissing }: ReturnType<typeof readStages>) => isMissing && !now.length && !owed.length && isOffering(message);

// The fact comes after the answer of the AI.
function levelTwoReply<Reply extends ProblemReply>(input: ProblemInput, reply: Reply, disc: DiSCProfile): Reply {
  const read = readStages(input, reply);
  if (beforeOffer(input, read)) return { ...reply, leadReplyText: LEAD_BEFORE_OFFER[disc], toldClues: [] };
  const { before, answer, now } = read;
  const owed = writtenClues(read.owed);
  const leadReplyText = owed.toldClues.length ? `${answer.replace(/[\p{L}\d]$/u, "$&.")} ${owed.leadReplyText}` : answer;
  return { ...reply, leadReplyText, toldClues: countedClues({ clues: input.leadCase.clues, before, leadReplyText, told: [...now, ...owed.toldClues] }) };
}

// Read again on the whole reply, or the seller would ask for what is already on the screen. The impact also counts in the lead's own words.
function countedClues({ clues, before, leadReplyText, told }: { clues: LeadClue[]; before: ReadonlySet<string>; leadReplyText: string; told: ToldClue[] }): ToldClue[] {
  const ids = new Set(told.map(({ clueId }) => clueId));
  const counted = [...told, ...acceptedClues([], clues, leadReplyText).filter(({ clueId }) => !ids.has(clueId))];
  const known = new Set([...before, ...counted.map(({ clueId }) => clueId)]);
  const impact = clues.find(({ id, stage, decisive }) => stage === "impact" && decisive && !known.has(id));
  // "Atrasa, sim." does not say what is lost.
  const loss = impact && completedStages(clues, known).includes("obstacle") && sentencesOf(leadReplyText).find((sentence) => tellsLoss(sentence) && stemsOf(sentence).length > 2);
  return loss ? [...counted, { clueId: impact.id, quote: loss }] : counted;
}

// In a sale the lead says only the lines of the case when the AI leaves out a fact that was due: what it told instead may deny the purchase.
// Any other question is for the AI, whose reply is refused when it is no answer at all.
function saleReply<Reply extends ProblemReply>(input: ProblemInput, reply: Reply, disc: DiSCProfile): Reply {
  const { message, history, scenario } = input;
  const read = readStages(input, reply);
  if (read.owed.length) return { ...reply, ...writtenClues(read.due) };
  if (beforeOffer(input, read)) return { ...reply, leadReplyText: LEAD_BEFORE_OFFER[disc], toldClues: [] };
  const { before, answer, now, requested } = read;
  if (deniesPurchase(answer, scenario, [message, ...history.map(({ content }) => content)]) || claimsNoHurry(answer, scenario) || isNoAnswer(answer, { message, history })) {
    throw new Error("Lead reply strays from the case");
  }
  const asksAgain = requested.size > 0 || history.some(({ role, content }) => role === "user" && wordsOf(content) === wordsOf(message));
  const isNew = now.some(({ clueId }) => !before.has(clueId));
  if (!asksAgain && !isNew && repeatsLead(answer, linesOfLead(history))) throw new RepeatedReply(reply);
  return { ...reply, leadReplyText: answer, toldClues: now };
}

export async function judgeDiagnosis(
  input: { leadCase: LeadCase; history: SimulationHistoryMessage[]; diagnosis: string; sessionId: string },
  options: ClassifyOptions,
): Promise<{ judgement: DiagnosisJudgement; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildJudgePrompt(input);
  const { intents, usage, model } = await classifyMessage({ schema: judgementSchema(input.diagnosis), system, prompt, sessionId: input.sessionId }, { ...options, models: getJudgeAiModels() });
  return { judgement: intents, usage, model };
}
