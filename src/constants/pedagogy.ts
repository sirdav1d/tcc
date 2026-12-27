import type { DiagnosisPeriod, DiagnosisStage, LevelOneDecision, LevelRubric, NegotiationMistake, SummaryPart } from "@/types/pedagogy";
import type { DiSCProfile, GameLevelId } from "@/types/domain";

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
  retry: "O lead não deu uma resposta clara.",
} as const;

// Shown above the two decision buttons, by the reason the conversation ended.
export const LEVEL_ONE_DECISION_PROMPTS = {
  answered: "O lead respondeu a todos os critérios. A empresa pode atender este lead?",
  outOfQuestions: "Suas perguntas acabaram. Com o que o lead contou, a empresa pode atender este lead?",
} as const;
// The lead's last words after each decision; no AI call writes them.
export const LEVEL_ONE_FAREWELLS: Readonly<Record<LevelOneDecision, string>> = {
  qualify: "Pode sim! Fico no aguardo.",
  disqualify: "Entendi. Valeu por me avisar.",
};

export const LEVEL_ONE_SEGMENT_QUESTION = "É para uso pessoal ou para a sua empresa?";
export const LEVEL_ONE_SIZE_QUESTION = "Quantas pessoas trabalham na equipe de vocês?";

// Level 2 panel items, in the order the lead's facts are asked for. The factId is the evidence ID the server reports.
export const LEVEL_TWO_STEPS: ReadonlyArray<{ id: "cause" | "consequence" | "impact" | "summary"; factId: string; label: string; instruction: string; example: string }> = [
  { id: "cause", factId: "pain-cause", label: "Causa", instruction: "Descubra o que causa o problema.", example: "O que está causando esse problema?" },
  { id: "consequence", factId: "pain-consequence", label: "Consequência", instruction: "Descubra o que o problema provoca na rotina do lead.", example: "O que esse problema provoca no dia a dia?" },
  { id: "impact", factId: "pain-impact", label: "Prejuízo em número", instruction: "Peça um número que mostre o prejuízo.", example: "Quanto se perde com isso por semana, em tempo, vendas ou dinheiro?" },
  { id: "summary", factId: "pain-summary", label: "Resumo confirmado", instruction: "Resuma o problema para o lead confirmar.", example: "Então [causa] provoca [consequência], e isso custa [número]. É isso mesmo?" },
];
export const LEVEL_TWO_INTRODUCTION_QUESTION = "Antes de te indicar uma opção, posso fazer algumas perguntas para entender o seu caso?";

// Each criterion of levels 2 to 5 as a short goal; the briefing lists them, so each one must fit half a column.
export const PEDAGOGY_CRITERION_GOALS: Readonly<Record<string, string>> = {
  "need-concluded": "Concluir do que o lead precisa",
  "need-supported": "Se apoiar no que o lead disse",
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
  1: { technique: "triagem", criteria: ["segment-confirmed", "size-confirmed", "redflags-checked", "fit-decision"], guidance: "Faça perguntas para confirmar cada critério do que é um cliente ideal (ICP). Depois decida: qualificar ou desqualificar o lead." },
  2: { technique: "investigacao_de_dor", criteria: ["need-concluded", "need-supported"], guidance: "Converse para entender do que o lead precisa. Depois escreva o diagnóstico, apoiado no que ele contou." },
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
  2: "Você concluiu do que o lead precisa e se apoiou no que ele contou.",
  3: "Você descobriu o motivo real da objeção e respondeu com a condição que resolve esse motivo.",
};
// Shown when the seller writes a decision before the buttons. The text never tells whether the lead fits.
export const LEVEL_ONE_DECISION_NOTICES: Record<LevelOneDecision, string> = {
  disqualify: "Você desqualificou rápido demais. Continue a conversa e descubra os critérios que faltam antes de decidir.",
  qualify: "Você qualificou rápido demais. Continue a conversa e descubra os critérios que faltam antes de decidir.",
};

// Visibility belongs to the frozen case. Each factual answer and its evidence use these same IDs.
export const PEDAGOGY_FACT_REVEAL_RULES: Record<string, string[]> = {
  "segment-confirmed": ["customer-segment"], "size-confirmed": ["sales-team-size"], "redflags-checked": [],
  "cause-investigated": ["pain-cause"], "consequence-investigated": ["pain-consequence"],
  "impact-measured": ["pain-impact"], "impact-confirmed": ["pain-summary"],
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
// A smaller loss in reais is not worth solving; the AI writes 4 or 10 reais now and then.
export const DIAGNOSIS_MONEY_MIN = 100;
// Highest believable count for a small team; amounts in reais keep the full range.
export const DIAGNOSIS_COUNT_LIMITS: Readonly<Record<DiagnosisPeriod, number>> = { "por dia": 5, "por semana": 20, "por mês": 60 };

export const DIAGNOSIS_STAGES: ReadonlyArray<{ id: DiagnosisStage; label: string }> = [
  { id: "today", label: "Como é hoje" },
  { id: "obstacle", label: "O que atrapalha" },
  { id: "goal", label: "O objetivo" },
];
export const MAX_SELLER_QUESTIONS = 10;
// Question ideas the Level 2 simulation offers after each answer of the lead.
export const IDEAS_PER_REPLY = 3;
// Share of the words of a fact that a reply must carry to count as telling it when the AI did not report it.
export const TOLD_FACT_SHARE = 0.7;
export const DIAGNOSIS_SUBMISSIONS = { simulation: 2, boss: 1 } as const;
export const MIN_DIAGNOSIS_SUPPORTS = 2;
export const WRITTEN_DIAGNOSIS_MAX_CHARACTERS = 600;

// Level 3: every seller message counts, since the proposal was already made and nobody introduces themselves.
export const MAX_NEGOTIATION_MESSAGES = 10;
export const NEGOTIATION_CONDITIONS = { min: 3, max: 4 } as const;
export const NEGOTIATION_OPENING_MAX_WORDS = 20;
// The voice of each profile, approved by the product owner. The AI reads the one about the other subject, or it repeats the example.
export const NEGOTIATION_OPENING_EXAMPLES: Readonly<Record<"price" | "delivery", Readonly<Record<DiSCProfile, string>>>> = {
  delivery: {
    D: "15 dias para entregar é muito.",
    I: "Amei! Só que 15 dias pra chegar é uma eternidade, hein 😬",
    S: "Gostei da proposta... só me preocupa um pouco esperar 15 dias pela entrega.",
    C: "O prazo de 15 dias úteis é maior do que eu havia planejado.",
  },
  price: {
    D: "Caro. E só em 2 vezes.",
    I: "Nossa, adorei! Mas esse valor em 2 vezes me assustou 😅",
    S: "Gostei da proposta, só que esse valor em 2 vezes fica pesado para mim.",
    C: "O valor, dividido em até 2 vezes, está acima do que eu havia previsto.",
  },
};
// When the AI only repeats the reason already told, the lead hands the question back, and the seller has something to answer.
export const LEAD_ASKS_BACK: Readonly<Record<DiSCProfile, string>> = {
  D: "Tá. E como vocês resolvem isso?",
  I: "Tá, mas e se acontecer comigo, como vocês fazem? 😅",
  S: "Entendi. E como vocês cuidariam disso no meu caso?",
  C: "Certo. De que forma a empresa trata esse ponto?",
};
// The last line before the lead accepts. A long one brought another complaint or story, right when the seller had solved it.
export const LEAD_IS_CONVINCED: Readonly<Record<DiSCProfile, string>> = {
  D: "Isso resolve.",
  I: "Aí sim, era isso que faltava! 🙌",
  S: "Que bom saber disso. Era o que me preocupava.",
  C: "Isso responde à minha preocupação.",
};
export const CONVINCED_MAX_WORDS = 18;
export const CONDITION_MIN_CHARACTERS = 3;
export const CONDITION_MAX_CHARACTERS = 120;
export const NEGOTIATION_STAGES: ReadonlyArray<{ id: "acknowledge" | "reason" | "answer"; label: string }> = [
  { id: "acknowledge", label: "Acolher" },
  { id: "reason", label: "Motivo real" },
  { id: "answer", label: "Resposta" },
];
export const NEGOTIATION_MISTAKE_LABELS: Readonly<Record<NegotiationMistake["kind"], string>> = {
  "early-discount": "Desconto antes do motivo real",
  confrontation: "Confronto",
  promise: "Promessa fora das condições",
};
