import type { DiagnosisPeriod, LevelOneDecisionNotice, LevelRubric, SummaryPart } from "@/types/pedagogy";
import type { GameLevelId } from "@/types/domain";

export const PEDAGOGY_RULE_VERSION = "pedagogy-v2" as const;

// A hedged value only counts as evidence when it is at least this fraction of the threshold away from it.
export const HEDGE_CLEAR_MARGIN = 0.2;

// Fractions of a delivery limit that the lead states as its own deadline. All of them clear HEDGE_CLEAR_MARGIN.
export const DELIVERY_ANSWER_RATIOS = { present: [0.25, 0.5, 0.75], absent: [1.5, 2, 3] } as const;

// The lead's budget is drawn within this distance of the company's average ticket, on the side of the limit its scenario requires.
export const BUDGET_TICKET_SPREAD = 0.3;
// Budget range, as fractions of the limit, when the average ticket has no value on that side.
export const BUDGET_LIMIT_RATIOS = { present: [0.5, 1 - HEDGE_CLEAR_MARGIN], absent: [1 + HEDGE_CLEAR_MARGIN, 2] } as const;

export const LEVEL_ONE_STEP_INSTRUCTIONS = {
  segment: "Descubra se é compra pessoal ou de empresa.",
  size: "Descubra o tamanho da equipe.",
  resale: "Descubra se é para uso próprio ou revenda.",
  budget: "Descubra quanto o lead pode investir.",
  delivery: "Descubra até quando o lead precisa receber.",
  redFlag: "Descubra se esta condição vale para o lead.",
  decision: "Agora decida: avançar ou desqualificar?",
  decisionBlocked: "Um impedimento já basta para decidir, sem perguntar o resto. Avançar ou desqualificar?",
  retry: "O lead não deu uma resposta clara.",
} as const;

export const LEVEL_ONE_SEGMENT_QUESTION = "É para uso pessoal ou para a sua empresa?";
export const LEVEL_ONE_SIZE_QUESTION = "Quantas pessoas trabalham na equipe de vocês?";

// Level 2 panel items, in the order the lead's facts are asked for. The factId is the evidence ID the server reports.
export const LEVEL_TWO_STEPS: ReadonlyArray<{ id: "cause" | "consequence" | "impact" | "summary"; factId: string; label: string; instruction: string; example: string }> = [
  { id: "cause", factId: "pain-cause", label: "Causa", instruction: "Descubra o que causa o problema.", example: "O que está causando esse problema?" },
  { id: "consequence", factId: "pain-consequence", label: "Consequência", instruction: "Descubra o que o problema provoca na rotina do lead.", example: "O que esse problema provoca no dia a dia?" },
  { id: "impact", factId: "pain-impact", label: "Prejuízo em número", instruction: "Peça um número que mostre o prejuízo.", example: "Quanto se perde com isso por semana, em tempo, vendas ou dinheiro?" },
  { id: "summary", factId: "pain-summary", label: "Resumo confirmado", instruction: "Resuma o problema para o lead confirmar.", example: "Então [causa] provoca [consequência], e isso custa [número]. É isso mesmo?" },
];
export const LEVEL_TWO_INTRODUCTION_QUESTION = "Para entender melhor esse problema, posso fazer algumas perguntas?";

// Each criterion of levels 2 to 5 as a short goal; the briefing lists them, so each one must fit half a column.
export const PEDAGOGY_CRITERION_GOALS: Readonly<Record<string, string>> = {
  "cause-investigated": "Descobrir a causa do problema",
  "consequence-investigated": "Entender o que o problema provoca na rotina",
  "impact-measured": "Conseguir um número que mostre o prejuízo",
  "impact-confirmed": "Confirmar com o lead o resumo do problema",
  acknowledged: "Reconhecer a preocupação do lead",
  "cause-isolated": "Descobrir o motivo real da objeção",
  "response-aligned": "Responder ao motivo real da objeção",
  "budget-checked": "Confirmar a verba da compra",
  "authority-checked": "Saber quem aprova a compra",
  "need-checked": "Achar a dor principal do lead",
  "timing-checked": "Saber o prazo da compra",
  "risk-checked": "Ver o que pode travar a compra",
  "crm-consistent": "Registrar os fatos no CRM",
  "value-confirmed": "Confirmar o ganho com a compra",
  "urgency-grounded": "Saber por que comprar agora",
  "decision-maker-confirmed": "Levar quem decide à reunião",
  "meeting-window-requested": "Propor horários de reunião",
  "meeting-agreed": "Fechar a data da reunião",
  "handoff-complete": "Passar o caso ao closer",
};
export const PEDAGOGY_RUBRICS: Record<GameLevelId, LevelRubric> = {
  0: { technique: "superficial", criteria: [], guidance: "Conclua as atividades guiadas de fundamentos." },
  1: { technique: "triagem", criteria: ["segment-confirmed", "size-confirmed", "redflags-checked", "fit-decision"], guidance: "Faça perguntas para confirmar cada critério do que é um cliente ideal (ICP). Depois decida: avançar com o lead ou desqualificar." },
  2: { technique: "investigacao_de_dor", criteria: ["cause-investigated", "consequence-investigated", "impact-measured", "impact-confirmed"], guidance: "Descubra a causa, a consequência e o número do prejuízo. Depois, resuma o problema para o lead confirmar." },
  3: { technique: "acolhimento_de_objecao", criteria: ["acknowledged", "cause-isolated", "response-aligned"], guidance: "Acolha a preocupação, isole a causa e responda ao critério confirmado." },
  4: { technique: "qualificacao_avancada", criteria: ["budget-checked", "authority-checked", "need-checked", "timing-checked", "risk-checked", "crm-consistent"], guidance: "Investigue BANT e riscos; registre fatos e pendências sem presumir autoridade pelo cargo." },
  5: { technique: "fechamento", criteria: ["value-confirmed", "urgency-grounded", "decision-maker-confirmed", "budget-checked", "risk-checked", "meeting-window-requested", "meeting-agreed", "handoff-complete"], guidance: "Confirme valor, urgência e decisor; combine uma agenda e registre o handoff com riscos." },
};
// Immediate feedback for each `violated:<code>` the evidence engine emits; prompt injection keeps its own path.
export const PEDAGOGY_VIOLATION_FEEDBACK: Readonly<Record<string, string>> = {
  "automatic-discount": "Desconto oferecido sem isolar a causa da objeção. Acolha a preocupação e investigue a causa antes de negociar.",
  confrontation: "Sua resposta soou como confronto. Mostre que entendeu o lead antes de responder.",
  "early-offer": "Você ofereceu a solução antes de conhecer o problema inteiro.",
  "early-summary": "Você resumiu o problema antes de o lead contar tudo.",
  "incomplete-summary": "O resumo precisa ter a causa, a consequência e o número do prejuízo.",
  "wrong-summary": "O resumo não combina com o que o lead disse. Releia as respostas dele.",
};
export const SUMMARY_PART_LABELS: Readonly<Record<SummaryPart, string>> = {
  cause: "a causa", consequence: "a consequência", impact: "o número do prejuízo",
  period: "o período do prejuízo (por dia, por semana ou por mês)",
};
// Text shown when a level is won; levels not listed keep the generic completion line.
export const LEVEL_COMPLETION_FEEDBACK: Partial<Record<GameLevelId, string>> = {
  2: "Você descobriu a causa, a consequência e o número do prejuízo, e o lead confirmou o seu resumo.",
};
export const LEVEL_ONE_DECISION_NOTICES: Record<LevelOneDecisionNotice, string> = {
  incomplete: "Ainda é cedo para decidir. Confirme os critérios que faltam.",
  mismatch: "A decisão ou o motivo não combina com o que o lead disse. Releia as respostas.",
};

// Visibility belongs to the frozen case. Each factual answer and its evidence use these same IDs.
export const PEDAGOGY_FACT_REVEAL_RULES: Record<string, string[]> = {
  "segment-confirmed": ["customer-segment"], "size-confirmed": ["sales-team-size"], "redflags-checked": [],
  "cause-investigated": ["pain-cause"], "consequence-investigated": ["pain-consequence"],
  "impact-measured": ["pain-impact"], "impact-confirmed": ["pain-summary"], "acknowledged": [],
  "cause-isolated": ["objection-criterion"], "response-aligned": [],
  "budget-checked": ["budget"], "authority-checked": ["decision-maker"],
  "need-checked": ["need"], "timing-checked": ["purchase-timing"], "risk-checked": ["risk"],
  "value-confirmed": ["need"], "urgency-grounded": ["purchase-timing"],
  "decision-maker-confirmed": ["decision-maker"], "meeting-window-requested": ["meeting-window"],
  "meeting-agreed": ["meeting-agreement"],
};

// Level 2 case limits: the AI writes the case, so the schema bounds every field before it is used.
export const DIAGNOSIS_TEXT_MAX_CHARACTERS = 140;
export const DIAGNOSIS_UNIT_MAX_CHARACTERS = 40;
export const DIAGNOSIS_IMPACT_RANGE = { min: 2, max: 9_999 };
// Highest believable count for a small team; amounts in reais keep the full range.
export const DIAGNOSIS_COUNT_LIMITS: Readonly<Record<DiagnosisPeriod, number>> = { "por dia": 5, "por semana": 20, "por mês": 60 };
