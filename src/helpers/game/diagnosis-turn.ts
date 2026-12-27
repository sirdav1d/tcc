import { DIAGNOSIS_SUBMISSIONS } from "@/constants/pedagogy";
import { completedStages, conversationMoment, stagesOf } from "./lead-case";
import { stageHint } from "./level-two-progress";
import type { ArenaPhase } from "@/types/simulation";
import type { SimulationHistoryMessage } from "@/types/domain";
import type { ConversationMoment, DiagnosisProgress, DiagnosisReview, DiagnosisStage, LeadCase, ToldClue } from "@/types/pedagogy";

export const EMPTY_DIAGNOSIS_PROGRESS: DiagnosisProgress = { toldClues: [], questions: 0, moment: "conversation", submissions: [], notice: null };

// The lead opens the conversation, so the first seller message is the only one without a question before it.
export function isPresentation(history: SimulationHistoryMessage[]): boolean {
  return !history.some((message) => message.role === "user");
}

export function leadTexts(history: SimulationHistoryMessage[]): { opening: string; replies: string[] } {
  const lead = history.filter((message) => message.role === "assistant").map((message) => message.content);
  return { opening: lead[0] ?? "", replies: lead.slice(1) };
}

function mergeTold(known: ToldClue[], fresh: ToldClue[]): ToldClue[] {
  const ids = new Set(known.map((clue) => clue.clueId));
  return [...known, ...fresh.filter((clue) => !ids.has(clue.clueId) && ids.add(clue.clueId))];
}

export type ConversationStep = { progress: DiagnosisProgress; closing: Exclude<ConversationMoment, "conversation"> | null; completed: DiagnosisStage[] };

// Each seller message after the presentation is a question; the lead's closing is said once, when the moment first changes to it.
export function advanceConversation(input: { progress: DiagnosisProgress; leadCase: LeadCase; told: ToldClue[]; presentation: boolean }): ConversationStep {
  const { progress, leadCase } = input;
  const toldClues = mergeTold(progress.toldClues, input.told);
  const questions = progress.questions + (input.presentation ? 0 : 1);
  const completed = completedStages(leadCase.clues, new Set(toldClues.map((clue) => clue.clueId)));
  const moment = conversationMoment({ completed: completed.length, stages: stagesOf(leadCase.clues).length, questions });
  const closing = moment !== "conversation" && moment !== progress.moment ? moment : null;
  return { progress: { ...progress, toldClues, questions, moment }, closing, completed };
}

export function submissionLimit(phase: ArenaPhase): number {
  return DIAGNOSIS_SUBMISSIONS[phase === "boss" ? "boss" : "simulation"];
}

const inventedQuote = (review: DiagnosisReview) => (review.invented ?? "").replace(/[.!?;,\s]+$/, "");

// The notice never reveals the need: it names a stage the lead talked about, or the sentence the seller invented.
export function diagnosisNotice(review: DiagnosisReview, leadName: string): string {
  const name = leadName.trim().split(/\s+/)[0];
  if (review.problem === "invented") return `${name} não disse isto: “${inventedQuote(review)}”. Tire esse trecho do diagnóstico.`;
  if (review.problem === "support") return `Você entendeu do que ${name} precisa. Agora cite pelo menos duas coisas que ${name} contou.`;
  const first = `Ainda não é disso que ${name} precisa.`;
  return review.missedStage ? `${first} Releia o que ${name} contou sobre: ${stageHint(review.missedStage)}.` : first;
}

// The attempt is over, so the text explains the rule that was missing instead of asking for another submission.
function lossReason(review: DiagnosisReview, leadName: string): string {
  const name = leadName.trim().split(/\s+/)[0];
  if (review.problem === "invented") return `O diagnóstico foi recusado porque ${name} não disse isto: “${inventedQuote(review)}”.`;
  if (review.problem === "support") return `Você entendeu do que ${name} precisava, mas faltou citar pelo menos duas coisas que ${name} contou.`;
  return `O diagnóstico foi recusado porque não era disso que ${name} precisava.`;
}

export type VerdictStep = { progress: DiagnosisProgress; approved: boolean; lost: boolean };

// The submission is spent whatever the verdict; a rejected one leaves a notice for the next try or, on the last one, for the result.
export function recordSubmission(progress: DiagnosisProgress, input: { text: string; review: DiagnosisReview; comment: string; phase: ArenaPhase; leadName: string }): VerdictStep {
  const submissions = [...progress.submissions, { text: input.text, review: input.review, comment: input.comment }];
  if (input.review.approved) return { progress: { ...progress, submissions, notice: null }, approved: true, lost: false };
  const left = submissionLimit(input.phase) - submissions.length;
  return {
    progress: { ...progress, submissions, notice: (left > 0 ? diagnosisNotice : lossReason)(input.review, input.leadName) },
    approved: false,
    lost: left <= 0,
  };
}
