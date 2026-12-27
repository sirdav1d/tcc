import { DIAGNOSIS_STAGES, DIAGNOSIS_SUBMISSIONS, MAX_SELLER_QUESTIONS } from "@/constants/pedagogy";
import { normalizeText } from "./red-flags";
import { askedStages, isOffering } from "./seller-question";
import type { AttemptDiagnosis, AttemptView } from "@/types/simulation";
import type { ConversationMoment, DiagnosisStage } from "@/types/pedagogy";
import type { GamePhase } from "@/types/domain";

export type DiagnosisPanelModel = {
  stages: Array<{ id: DiagnosisStage; label: string; hint: string; done: boolean }>;
  // Only the simulation tells the player that the diagnosis is open; the challenge never shows suggestions.
  complete: boolean;
  ideas: string[];
};

// Until the server sends the diagnosis, the panel shows an attempt that has not started the conversation.
export function emptyDiagnosis(phase: GamePhase): AttemptDiagnosis {
  return {
    moment: "conversation",
    questions: 0,
    stages: DIAGNOSIS_STAGES.map(({ id }) => ({ id, done: false })),
    hints: [],
    submissionsLeft: phase === "boss" ? DIAGNOSIS_SUBMISSIONS.boss : DIAGNOSIS_SUBMISSIONS.simulation,
    notice: null,
    draft: null,
    result: null,
  };
}

// Before the lead speaks there is no case, so the server does not know yet that level two will have three stages.
export const levelTwoDiagnosis = (diagnosis: AttemptDiagnosis | null, phase: GamePhase) =>
  diagnosis && (diagnosis.questions > 0 || diagnosis.stages.length === DIAGNOSIS_STAGES.length) ? diagnosis : emptyDiagnosis(phase);

export function questionsLeft(diagnosis: Pick<AttemptDiagnosis, "questions">) {
  return Math.max(0, MAX_SELLER_QUESTIONS - diagnosis.questions);
}

export function questionsLeftText(count: number) {
  if (count === 0) return "Não restam perguntas.";
  return count === 1 ? "Resta 1 pergunta." : `Restam ${count} perguntas.`;
}

// The draft outlives the drawer and a page reload, but only for the attempt it belongs to.
export function diagnosisDraftKey(attemptId: string) {
  return `cernify:level-two-diagnosis:${attemptId}`;
}

// The AI writes some of them the way the lead types, all in lower case.
export const startsUpper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// `ideas` follow the lead's last answer. After a reload, or when they fail, the ones written with the case take their place,
// but never before the lead answers a question: they name what only the conversation should bring up.
export function buildDiagnosisPanel(diagnosis: AttemptDiagnosis, phase: GamePhase, ideas: string[] | null = null): DiagnosisPanelModel {
  const doneById = new Map(diagnosis.stages.map(({ id, done }) => [id, done]));
  const stages = DIAGNOSIS_STAGES.flatMap(({ id, label, hint }) => (doneById.has(id) ? [{ id, label, hint, done: doneById.get(id)! }] : []));
  const open = phase === "simulation" && !stages.every((stage) => stage.done);
  const caseIdeas = diagnosis.questions > 0 ? diagnosis.hints.map((hint) => hint.question) : [];
  return {
    stages,
    complete: phase === "simulation" && !open && diagnosis.moment === "ready" && !diagnosis.result,
    ideas: open ? (ideas ?? caseIdeas).map(startsUpper) : [],
  };
}

// true opens the drawer, false closes it, null leaves it as it is.
export function diagnosisDrawerTransition(before: ConversationMoment, after: ConversationMoment): boolean | null {
  if (after === "conversation") return false;
  if (after === "closed") return true;
  return before === "conversation" ? true : null;
}

export function leadFirstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

// The offer waits for the two stages, and the lead has asked how much it is.
const LEAD_ASKS_PRICE = /\bquanto (?:e|fica|custa|sai|seria)\b|\bqual (?:e |seria )?o (?:preco|valor)\b|\bproposta\b/;
// This many questions that reached no new stage: the seller is going round in circles.
const IDLE_QUESTIONS = 4;
export const stageHint = (stage: DiagnosisStage) => DIAGNOSIS_STAGES.find(({ id }) => id === stage)!.hint;
// Whose routine it is: away from the panel, the sentence stands alone.
const missingStage = (stage: DiagnosisStage, lead: string) => (stage === "obstacle" ? stageHint(stage) : `${stageHint(stage)} ${lead}`);

// Levels two and four: nothing on the screen said why the diagnosis or the button of the offer did not come, and the match had no way out.
// Null when there is nothing to say. The challenge and level five give no help.
const BEFORE: Partial<Record<number, string>> = { 2: "indicar uma solução", 4: "enviar a proposta" };
export function missingStageNotices({ levelId, phase, status, sale, diagnosis, messages, lead }: Pick<AttemptView, "levelId" | "phase" | "status" | "sale" | "diagnosis" | "messages" | "lead">): string[] | null {
  const before = BEFORE[levelId];
  if (!before || phase !== "simulation" || status !== "active" || !diagnosis?.questions || diagnosis.moment !== "conversation" || (levelId === 4 && sale?.moment !== "problem")) return null;
  const missing = diagnosis.stages.filter(({ done }) => !done).map(({ id }) => id);
  const last = (role: "user" | "assistant") => normalizeText(messages.findLast((message) => message.role === role)?.content ?? "");
  const idle = diagnosis.questions - (diagnosis.stages.length - missing.length) >= IDLE_QUESTIONS;
  if (!missing.length || !(idle || isOffering(last("user")) || LEAD_ASKS_PRICE.test(last("assistant")))) return null;
  const firstName = leadFirstName(lead?.name);
  const name = firstName ? `de ${firstName}` : "do lead";
  const question = diagnosis.hints.find((hint) => askedStages(hint.question, { impact: true }).has(missing[0]))?.question;
  const what = `Antes de ${before}, descubra ${missing.map((id) => missingStage(id, name)).join(" e ")}.`;
  return [question ? `${what} Pergunte, por exemplo: “${question}”` : what];
}
