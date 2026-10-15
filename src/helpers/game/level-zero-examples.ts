import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES, LEVEL_ZERO_METHODOLOGY_CARDS } from "@/constants/level-zero";
import type { LevelZeroExample, LevelZeroLeadDraft } from "@/types/level-zero";

export function buildLevelZeroMaterial(example: LevelZeroExample) {
  const prompts = buildPracticePrompts(example);
  return {
    crmDraft: buildCrmDraft(example),
    discCards: LEVEL_ZERO_FLASHCARDS,
    methodologyCards: LEVEL_ZERO_METHODOLOGY_CARDS,
    questions: LEVEL_ZERO_MATCHES.map((question) => ({
      ...question,
      prompt: prompts[question.id],
    })),
  };
}

function buildCrmDraft(example: LevelZeroExample): LevelZeroLeadDraft {
  return {
    company: example.company,
    contactName: `${example.contactName}, ${example.contactRole}`,
    authority: `${example.contactName} recomenda; ${example.approverRole} aprova.`,
    pain: `${sentence(example.pain)} ${sentence(example.impact)}`,
    budget: "Não definido; confirmar.",
    timing: sentence(example.purchaseTrigger),
    nextStep: `${example.contactName} convida ${example.approverRole} para avaliar o investimento ${example.nextMeeting}.`,
  };
}

function buildPracticePrompts(example: LevelZeroExample): Record<string, string> {
  return {
    budget: `${example.contactName} ainda não sabe quanto a empresa pode investir. Qual critério precisa ser confirmado?`,
    authority: `${example.contactName} recomenda a solução, mas a aprovação depende de quem ocupa o cargo de ${example.approverRole}. Qual critério isso esclarece?`,
    need: `No caso de ${example.company}: “${sentence(example.pain)} ${sentence(example.impact)}” A qual critério essa informação se refere?`,
    timing: `O cliente informa: “${sentence(example.purchaseTrigger)}” Qual critério isso esclarece?`,
    disc: `Na conversa com ${example.company}, o contato pede dados e critérios antes de decidir. Como você adapta a abordagem?`,
    handoff: `Você confirmou o problema de ${example.company}, mas faltam orçamento e aprovação. O que registra e combina com ${example.contactName}?`,
  };
}

function sentence(value: string) {
  return `${value.trim().replace(/[.!?]+$/, "")}.`;
}
