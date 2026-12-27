import { MAX_SELLER_QUESTIONS } from "@/constants/pedagogy";
import { buildPendingChecklist, CHECKLIST_ID_BY_FACT_ID, criterionView, lowerInitial } from "@/helpers/game/level-one-progress";
import { redFlagKind } from "@/helpers/game/red-flags";
import type { GameLevelId, IcpCriteria } from "@/types/domain";
import type { AssessmentEvidence, IcpScenarioFacts, LevelOneDecision } from "@/types/pedagogy";
import type { AttemptChecklistItem, AttemptView, TurnKind } from "@/types/simulation";

const QUALIFY_MESSAGE = "Conseguimos te atender! Posso te apresentar a um especialista?";
// Level 4 goes on with the same lead: the offer comes only after the problem.
const SALE_QUALIFY_MESSAGE = "Conseguimos te atender, e antes de te enviar a proposta quero entender o que está acontecendo no seu caso.";
const NEUTRAL_REFUSAL = "Agradeço por explicar. Pelo que você me contou, hoje não conseguimos te atender.";
const RED_FLAG_REFUSALS = {
  resale: "Agradeço por explicar. Hoje não atendemos compras para revenda.",
  budget: "Agradeço por explicar. Hoje não temos uma opção que caiba no seu orçamento.",
  delivery: "Agradeço por explicar. Hoje não conseguimos entregar no prazo de que você precisa.",
};
const SEGMENT_REFUSALS = {
  B2B: "Agradeço por explicar. Hoje atendemos só empresas.",
  B2C: "Agradeço por explicar. Hoje atendemos só pessoas físicas.",
};
const REAL_LIFE_NOTE = "Em um atendimento real, esse impedimento já bastaria para desqualificar. Aqui você investigou todos os critérios para treinar.";

// The screen and the server read the same attempt. The first seller message is the introduction, which is not a question.
export function levelOneConversation(attempt: Pick<AttemptView, "levelId" | "messages" | "checklist">): { questions: number; closed: boolean } {
  const sent = attempt.messages.filter((message) => message.role === "user").length;
  const questions = Math.max(0, sent - 1);
  const answered = attempt.checklist.length > 0 && attempt.checklist.every((item) => item.state !== "pending");
  return { questions, closed: attempt.levelId === 1 && (answered || questions >= MAX_SELLER_QUESTIONS) };
}

export function levelOneDecision(kind: TurnKind | undefined): LevelOneDecision | null {
  return kind === "qualify" || kind === "disqualify" ? kind : null;
}

// The player compares each answer with the criterion; only the result says which ones the lead meets.
export function hideVerdicts(checklist: AttemptChecklistItem[]): AttemptChecklistItem[] {
  return checklist.map((item) => item.state === "pending" ? item : { ...item, state: "answered" });
}

type MessageContext = { checklist: AttemptChecklistItem[]; icpCriteria: IcpCriteria | null; levelId?: GameLevelId };

export function decisionMessage(decision: LevelOneDecision, { checklist, icpCriteria, levelId = 1 }: MessageContext): string {
  if (decision === "qualify") return levelId === 1 ? QUALIFY_MESSAGE : SALE_QUALIFY_MESSAGE;
  const blocking = checklist.find((item) => item.state === "verified-blocking");
  return (blocking && refusalFor(blocking, icpCriteria)) ?? NEUTRAL_REFUSAL;
}

function refusalFor({ id, label }: AttemptChecklistItem, icpCriteria: IcpCriteria | null): string | undefined {
  if (id === "segment") return icpCriteria ? SEGMENT_REFUSALS[icpCriteria.segments[0]] : undefined;
  if (id === "size") {
    const size = icpCriteria?.size;
    return size ? `Agradeço por explicar. Hoje atendemos equipes a partir de ${size.minimum} ${size.label}.` : undefined;
  }
  const kind = redFlagKind(label);
  return kind === "other" ? `Agradeço por explicar. Hoje não conseguimos te atender por este motivo: ${label}.` : RED_FLAG_REFUSALS[kind];
}

export function decisionFeedback({ icp, evidence, decision }: { icp: IcpScenarioFacts; evidence: AssessmentEvidence[]; decision: LevelOneDecision }): string {
  const known = new Set(evidence.filter((item) => item.kind === "observed").flatMap((item) => item.factIds)
    .map((factId) => CHECKLIST_ID_BY_FACT_ID[factId] ?? factId));
  const criteria = buildPendingChecklist(icp.criteria);
  const open = criteria.filter((item) => !known.has(item.id));
  const failingId = icp.failing?.replace("redFlag:", "red-flag:");
  const failing = criteria.find((item) => item.id === failingId);
  const text = decisionText(decision, failing, open);
  return failing && open.length === 0 ? `${text} ${REAL_LIFE_NOTE}` : text;
}

function decisionText(decision: LevelOneDecision, failing: AttemptChecklistItem | undefined, open: AttemptChecklistItem[]): string {
  if (decision === "disqualify" && !failing) return "Nada impedia o atendimento deste lead. A decisão certa era qualificar.";
  if (decision === "qualify" && failing) {
    return open.includes(failing)
      ? `O lead não atende a este critério, e a conversa não chegou a confirmar isso: ${criterionName(failing)}. A decisão certa era desqualificar.`
      : `O lead confirmou que não atende a este critério: ${criterionName(failing)}. A decisão certa era desqualificar.`;
  }
  if (open.length) return `Sua decisão estava certa, mas as perguntas acabaram antes de você confirmar: ${open.map(criterionName).join(", ")}.`;
  return failing
    ? `O lead confirmou que não atende a este critério: ${criterionName(failing)}. Por isso, desqualificar foi a decisão certa.`
    : "Nenhuma resposta do lead impediu o atendimento. Por isso, qualificar foi a decisão certa.";
}

// A condition the manager wrote freely has no title of its own, so it is quoted.
function criterionName(item: AttemptChecklistItem): string {
  const isFree = item.id.startsWith("red-flag:") && redFlagKind(item.label) === "other";
  return isFree ? `“${item.label}”` : lowerInitial(criterionView(item).title);
}
