import "server-only";
import type { WarmupLevel } from "@/types/warmup";

export const WARMUP_ANSWERS: Record<WarmupLevel, Record<string,{answer:string; explanation:string}>> = {
  1: { "n1-fit":{answer:"investigate",explanation:"Interesse não comprova aderência: confirme os critérios do ICP."}, "n1-flag":{answer:"exclude",explanation:"Uma restrição de atendimento precisa ser verificada antes da passagem ao closer."}, "n1-decision":{answer:"disqualify",explanation:"A decisão deve respeitar a red flag confirmada e registrar seu motivo."} },
  2: { "n2-symptom":{answer:"symptom",explanation:"O relato de atraso descreve o sintoma, não sua origem."}, "n2-cause":{answer:"investigate",explanation:"Localize a etapa e a origem do problema antes de propor solução."}, "n2-impact":{answer:"confirm",explanation:"Use o impacto revelado pelo caso e confirme suas consequências."} },
  3: { "n3-type":{answer:"cause",explanation:"Preço pode esconder dúvida de valor ou restrição de orçamento."}, "n3-welcome":{answer:"acknowledge",explanation:"Reconhecer a preocupação abre espaço para compreender seu contexto."}, "n3-isolate":{answer:"isolate",explanation:"Confirme o impedimento principal e responda ao critério real."} },
  4: { "n4-priority":{answer:"uncertain",explanation:"O CRM deve distinguir fatos, incertezas e riscos sem inventar respostas."}, "n4-authority":{answer:"validate",explanation:"Cargo não equivale a autoridade: confirme quem aprova a compra."}, "n4-bant":{answer:"all",explanation:"BANT exige validar as quatro dimensões conforme o caso."} },
  5: { "n5-signal":{answer:"specific",explanation:"Um sinal específico inicia a confirmação de valor e decisão, não a substitui."}, "n5-handoff":{answer:"complete",explanation:"A passagem depende de identidade correta, qualificação e agenda sustentada pelo caso."}, "n5-urgency":{answer:"legitimate",explanation:"Urgência nasce de prazo e consequência reais, confirmados pelo lead."} },
};
