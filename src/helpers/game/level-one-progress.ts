import { LEVEL_ONE_SEGMENT_QUESTION, LEVEL_ONE_SIZE_QUESTION, LEVEL_ONE_STEP_INSTRUCTIONS } from "@/constants/pedagogy";
import { redFlagQuestion } from "@/helpers/game/level-one-feedback";
import { redFlagKind } from "@/helpers/game/red-flags";
import { bossHelpStarted } from "@/helpers/game/clock";
import type { IcpCriteria } from "@/types/domain";
import type { LevelOneSupport } from "@/types/pedagogy";
import type { AttemptChecklistItem, AttemptView, LevelOneSeller } from "@/types/simulation";

const CHECKLIST_ID_BY_FACT_ID: Readonly<Record<string, string>> = {
  "customer-segment": "segment",
  "sales-team-size": "size",
};

const ADVANCE_EXAMPLE = "Conseguimos te atender! Posso te apresentar a um especialista?";

// The attempt only receives its checklist with the lead's first message. Until then the panel shows the same items, all
// pending, built from the company's ICP; ids and labels follow private.simulation_attempt_view.
export function buildPendingChecklist(icp: IcpCriteria | null): AttemptChecklistItem[] {
  if (!icp) return [];
  return [
    { id: "segment", label: "Segmento", state: "pending" },
    ...(icp.size ? [{ id: "size", label: "Porte mínimo", state: "pending" as const }] : []),
    ...icp.redFlags.map((label, index) => ({ id: `red-flag:${index}`, label, state: "pending" as const })),
  ];
}

export function levelOneSupport(attempt: Pick<AttemptView, "phase" | "status" | "bossTimeLimitMs">, remainingMs: number | null): LevelOneSupport {
  if (attempt.status !== "active") return "ended";
  if (attempt.phase !== "boss") return "guided";
  if (remainingMs === null || !bossHelpStarted(remainingMs, attempt.bossTimeLimitMs)) return "independent";
  return "assisted";
}

export function buildLevelOneProgress(checklist: AttemptChecklistItem[], vagueFactId: string | null, support: LevelOneSupport = "guided") {
  const blocking = support === "guided" ? checklist.find((item) => item.state === "verified-blocking") : undefined;
  const unanswered = checklist.filter((item) => item.state === "pending");
  const pending = blocking ? [] : unanswered;
  const vagueChecklistId = vagueFactId ? CHECKLIST_ID_BY_FACT_ID[vagueFactId] ?? vagueFactId : null;
  const current = pending.find((item) => item.id === vagueChecklistId) ?? pending[0];
  // One blocking criterion is enough to decide, so the instruction frees the player from asking the others.
  const decisionInstruction = LEVEL_ONE_STEP_INSTRUCTIONS[blocking && unanswered.length ? "decisionBlocked" : "decision"];
  if (!current) return { currentStep: null, decisionReady: true, decisionInstruction, decisionExamples: support === "guided" ? decisionExamples(blocking) : null };
  const instruction = current.id === vagueChecklistId ? `${LEVEL_ONE_STEP_INSTRUCTIONS.retry} ${instructionFor(current)}` : instructionFor(current);
  return { currentStep: { factId: current.id, label: current.label, instruction, example: exampleFor(current) }, decisionReady: false, decisionInstruction, decisionExamples: null };
}

export function buildLevelOneIntroduction({ leadName, seller }: { leadName?: string; seller?: LevelOneSeller }): string {
  const leadFirstName = firstToken(leadName);
  const greeting = leadFirstName ? `Oi, ${leadFirstName}!` : "Oi!";
  const sellerName = firstToken(seller?.name);
  const company = companyName(seller?.company);
  const sellerLine = sellerName ? `Aqui é ${sellerName}${company ? `, da ${company}` : ""}.` : company ? `Aqui é da ${company}.` : "";
  return `${greeting} ${sellerLine ? `${sellerLine} ` : ""}Para te indicar a melhor opção, posso fazer algumas perguntas rápidas?`;
}

function firstToken(value?: string) {
  return value?.trim().split(/\s+/)[0] ?? "";
}

// Sign-up names the tenant after the e-mail domain, which is not a name to say out loud.
function companyName(value?: string) {
  const name = value?.trim().replace(/\s+/g, " ") ?? "";
  return /^\S+\.\S+$/.test(name) ? "" : name;
}

function decisionExamples(blocking: AttemptChecklistItem | undefined) {
  return { advance: ADVANCE_EXAMPLE, disqualify: `Obrigado por explicar. Hoje não conseguimos te atender por este motivo: ${reasonFor(blocking)}.` };
}

function reasonFor(item: AttemptChecklistItem | undefined): string {
  if (!item) return "[diga o motivo]";
  if (item.id === "segment") return "tipo de cliente";
  if (item.id === "size") return "tamanho da equipe";
  return item.label;
}

function exampleFor(item: AttemptChecklistItem): string {
  if (item.id === "segment") return LEVEL_ONE_SEGMENT_QUESTION;
  if (item.id === "size") return LEVEL_ONE_SIZE_QUESTION;
  return redFlagQuestion(item.label);
}

function instructionFor(item: AttemptChecklistItem): string {
  if (item.id === "segment") return LEVEL_ONE_STEP_INSTRUCTIONS.segment;
  if (item.id === "size") return LEVEL_ONE_STEP_INSTRUCTIONS.size;
  const kind = redFlagKind(item.label);
  return LEVEL_ONE_STEP_INSTRUCTIONS[kind === "other" ? "redFlag" : kind];
}
