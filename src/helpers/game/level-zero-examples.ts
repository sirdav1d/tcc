import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES, LEVEL_ZERO_METHODOLOGY_CARDS } from "@/constants/level-zero";
import type { LevelZeroExample, LevelZeroLeadDraft } from "@/types/level-zero";

export function buildLevelZeroMaterial(example: LevelZeroExample) {
  const evidence = buildEvidence(example);
  const prompts = buildPracticePrompts(example);
  return {
    crmExcerpts: buildCrmExcerpts(example),
    discCards: LEVEL_ZERO_FLASHCARDS,
    methodologyCards: LEVEL_ZERO_METHODOLOGY_CARDS.map((card) => ({
      ...card,
      answer: `${card.answer} No caso do seu treino: ${evidence[card.id]}`,
    })),
    questions: LEVEL_ZERO_MATCHES.map((question) => ({
      ...question,
      prompt: prompts[question.id],
    })),
  };
}

function buildCrmExcerpts(example: LevelZeroExample): Record<keyof LevelZeroLeadDraft, string> {
  const contact = `${example.contactName}, ${example.contactRole} da empresa ${example.company}.`;
  return {
    company: contact,
    contactName: contact,
    authority: `${example.contactName} recomenda a solução. Quem aprova o investimento ocupa o cargo de ${example.approverRole}.`,
    pain: `${sentence(example.pain)} ${sentence(example.impact)}`,
    budget: "Ainda não temos orçamento definido.",
    timing: sentence(example.purchaseTrigger),
    nextStep: `${example.contactName} vai convidar quem ocupa o cargo de ${example.approverRole} para uma reunião ${example.nextMeeting}, para avaliar o investimento.`,
  };
}

function buildEvidence(example: LevelZeroExample): Record<string, string> {
  return {
    budget: "O orçamento ainda está pendente. Registre o que falta confirmar na reunião, sem atribuir um valor ao cliente.",
    authority: `${example.contactName} recomenda; quem ocupa o cargo de ${example.approverRole} aprova. São papéis diferentes na decisão.`,
    need: `${sentence(example.pain)} A consequência relatada é: ${sentence(example.impact)} Confirme essa relação antes de sugerir uma solução.`,
    timing: `O cliente informou: “${sentence(example.purchaseTrigger)}” A reunião ${example.nextMeeting} é apenas o próximo passo.`,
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
