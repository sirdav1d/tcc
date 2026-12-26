import { DIAGNOSIS_STAGES, DIAGNOSIS_SUBMISSIONS, MAX_SELLER_QUESTIONS } from "@/constants/pedagogy";
import type { AttemptDiagnosis } from "@/types/simulation";
import type { ConversationMoment, DiagnosisStage } from "@/types/pedagogy";
import type { GamePhase } from "@/types/domain";

export type DiagnosisPanelModel = {
  stages: Array<{ id: DiagnosisStage; label: string; done: boolean }>;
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
  const stages = DIAGNOSIS_STAGES.map(({ id, label }) => ({
    id,
    label,
    done: diagnosis.stages.some((stage) => stage.id === id && stage.done),
  }));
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
