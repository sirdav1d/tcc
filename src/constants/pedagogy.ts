import type { DiagnosisStage, LevelOneDecision, LevelRubric, NegotiationMistake } from "@/types/pedagogy";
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

// The name of the two decision buttons, by the reason the conversation ended. Only `outOfQuestions` is shown above them.
export const LEVEL_ONE_DECISION_PROMPTS = {
  answered: "O lead respondeu a todos os critérios. A empresa pode atender este lead?",
  outOfQuestions: "Suas perguntas acabaram. Com o que o lead contou, a empresa pode atender este lead?",
  // Level 5 does not say whether a criterion was left open.
  unaided: "Com o que o lead contou, a empresa pode atender este lead?",
} as const;
// The lead's last words after each decision; no AI call writes them.
export const LEVEL_ONE_FAREWELLS: Readonly<Record<LevelOneDecision, string>> = {
  qualify: "Pode sim! Fico no aguardo.",
  disqualify: "Entendi. Valeu por me avisar.",
};

export const LEVEL_ONE_SEGMENT_QUESTION = "É para uso pessoal ou para a sua empresa?";
export const LEVEL_ONE_SIZE_QUESTION = "Quantas pessoas trabalham na equipe de vocês?";

export const LEVEL_TWO_INTRODUCTION_QUESTION = "Antes de te indicar uma opção, posso fazer algumas perguntas para entender o seu caso?";

// Each criterion of levels 2 to 5 as a short goal; the briefing lists them, so each one must fit half a column.
export const PEDAGOGY_CRITERION_GOALS: Readonly<Record<string, string>> = {
  "fit-decision": "Decidir se a empresa atende o lead",
  "need-concluded": "Concluir do que o lead precisa",
  "need-supported": "Se apoiar no que o lead disse",
  acknowledged: "Reconhecer a preocupação do lead",
  "cause-isolated": "Descobrir o motivo real da objeção",
  "response-aligned": "Responder ao motivo real da objeção",
  "need-checked": "Entender o problema do lead",
  "crm-consistent": "Anotar no CRM o que o lead contou",
  "meeting-agreed": "Marcar a reunião com o closer",
  "handoff-complete": "Escrever o relatório para o closer",
};
export const PEDAGOGY_RUBRICS: Record<GameLevelId, LevelRubric> = {
  0: { technique: "superficial", criteria: [], guidance: "Conclua as atividades guiadas de fundamentos." },
  1: { technique: "triagem", criteria: ["segment-confirmed", "size-confirmed", "redflags-checked", "fit-decision"], guidance: "Faça perguntas para confirmar cada critério do que é um cliente ideal (ICP). Depois decida: qualificar ou desqualificar o lead." },
  2: { technique: "investigacao_de_dor", criteria: ["need-concluded", "need-supported"], guidance: "Converse para entender do que o lead precisa. Depois escreva o diagnóstico, apoiado no que ele contou." },
  3: { technique: "acolhimento_de_objecao", criteria: ["acknowledged", "cause-isolated", "response-aligned"], guidance: "Acolha a preocupação, isole a causa e responda ao critério confirmado." },
  4: { technique: "qualificacao_avancada", criteria: ["fit-decision", "need-checked", "cause-isolated", "response-aligned"], guidance: "Decida se a empresa atende o lead, entenda o problema dele e responda ao motivo real da objeção." },
  5: { technique: "fechamento", criteria: ["fit-decision", "need-checked", "cause-isolated", "response-aligned", "crm-consistent", "handoff-complete", "meeting-agreed"], guidance: "Convença o lead, anote no CRM o que ele contou, escreva o relatório para o closer e marque a reunião." },
};
// Immediate feedback for each `violated:<code>` the evidence engine emits; prompt injection keeps its own path.
export const PEDAGOGY_VIOLATION_FEEDBACK: Readonly<Record<string, string>> = {
  confrontation: "Sua resposta soou como confronto. Mostre que entendeu o lead antes de responder.",
  "early-offer": "Você ofereceu a solução antes de conhecer o problema inteiro.",
  "early-summary": "Você resumiu o problema antes de o lead contar tudo.",
  "incomplete-summary": "O resumo precisa ter a causa, a consequência e o número do prejuízo.",
  "wrong-summary": "O resumo não combina com o que o lead disse. Releia as respostas dele.",
};
// Text shown when a level is won. Level one writes its own, from the criteria of the lead.
export const LEVEL_COMPLETION_FEEDBACK: Partial<Record<GameLevelId, string>> = {
  2: "Você concluiu do que o lead precisa e se apoiou no que ele contou.",
  3: "Você descobriu o motivo real da objeção e respondeu com a condição que resolve esse motivo.",
  4: "Você qualificou o lead certo, entendeu o problema dele e respondeu à objeção com a condição que resolve o motivo real.",
  5: "Você convenceu o lead, teve o relatório aprovado e marcou a reunião com o closer.",
};
// Shown when the seller writes a decision before the buttons. The text never tells whether the lead fits.
export const LEVEL_ONE_DECISION_NOTICES: Record<LevelOneDecision, string> = {
  disqualify: "Você desqualificou rápido demais. Continue a conversa e descubra os critérios que faltam antes de decidir.",
  qualify: "Você qualificou rápido demais. Continue a conversa e descubra os critérios que faltam antes de decidir.",
};

// The fact that proves each level one criterion. The red flags are facts of their own.
export const PEDAGOGY_FACT_REVEAL_RULES: Record<string, string[]> = {
  "segment-confirmed": ["customer-segment"], "size-confirmed": ["sales-team-size"], "redflags-checked": [],
};

// Situation, problem and implication of SPIN Selling. What the lead wants is to be rid of the problem, so asking for it taught nothing. The
// ids are the ones the database knows.
export const DIAGNOSIS_STAGES: ReadonlyArray<{ id: DiagnosisStage; label: string; hint: string }> = [
  { id: "today", label: "Contexto", hint: "como é o dia a dia" },
  { id: "obstacle", label: "Problema", hint: "o que dá errado" },
  { id: "impact", label: "Impacto", hint: "o que o problema prejudica na rotina" },
];
// What to ask when the case has no good question for the stage. Each one asks for that stage and nothing else, so the lead always tells its fact.
export const STAGE_QUESTIONS: Readonly<Record<DiagnosisStage, readonly string[]>> = {
  today: ["Para que você mais usa o que tem hoje?", "Como é o seu dia a dia hoje?"],
  obstacle: ["O que mais te atrapalha hoje?", "O que te fez procurar a gente agora?", "O que está dando errado hoje?"],
  // A guess the lead confirms or corrects. "O que acontece com o seu trabalho?" has an obvious answer, and no seller asks it.
  impact: ["Isso já te deixou na mão em alguma hora importante?", "Isso tem atrapalhado muito a sua rotina?"],
};
// A proposal accepted before the seller knows the case left nothing else to say.
export const LEAD_BEFORE_OFFER: Readonly<Record<DiSCProfile, string>> = {
  D: "Ainda não. Primeiro entende o meu caso. Pode perguntar.",
  I: "Opa, calma! 😄 Antes da proposta, quero que você entenda bem o meu caso. Pode perguntar!",
  S: "Antes da proposta, eu queria ter certeza de que você entendeu o meu caso. Pode perguntar mais, eu explico.",
  C: "Antes de uma proposta, preciso que você conheça melhor o meu caso. Pode continuar com as perguntas.",
};
export const MAX_SELLER_QUESTIONS = 10;
// Question ideas a simulation offers after each answer of the lead.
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
// In a sale the lead always says one of these, drawn for the attempt: the approved line and two others in the same voice.
export const SALE_IS_CONVINCED: Readonly<Record<DiSCProfile, readonly string[]>> = {
  D: [LEAD_IS_CONVINCED.D, "Era isso que faltava.", "Assim fica bom."],
  I: [LEAD_IS_CONVINCED.I, "Boa, agora gostei de verdade! 😄", "Nossa, que alívio ouvir isso! 🙌"],
  S: [LEAD_IS_CONVINCED.S, "Que alívio, era bem isso que me preocupava.", "Agora eu me sinto em boas mãos."],
  C: [LEAD_IS_CONVINCED.C, "Esse ponto está resolvido para mim.", "Era a informação que faltava para a minha decisão."],
};
export const CONVINCED_MAX_WORDS = 18;
// Level 4: the lead's answer to "Qualificar lead", which no AI call writes. It invites the questions about the problem.
export const QUALIFIED_REPLIES: Readonly<Record<DiSCProfile, string>> = {
  D: "Ótimo. Pode perguntar.",
  I: "Que notícia boa! 🙌 Pergunta à vontade, eu conto tudo!",
  S: "Que bom saber disso! Pode perguntar, eu explico.",
  C: "Boa notícia. Pode perguntar, eu explico os detalhes.",
};
// The same button with a lead the company does not serve: the attempt ends there, so the lead leaves instead of inviting questions.
export const WRONGLY_QUALIFIED_REPLIES: Readonly<Record<DiSCProfile, string>> = {
  D: "Agora não dá. Falo com você depois.",
  I: "Eita, preciso sair agora! Depois a gente se fala 😊",
  S: "Preciso sair agora, mas depois eu te chamo, tá bom?",
  C: "Preciso encerrar por agora. Retomo o contato depois.",
};
// Level 4 with no AI to answer: what the lead says when the case has no line for the moment. Changing `askAgain` makes the questions of the
// attempts still running count again, because the recorded line is what tells them apart.
export const SALE_RESERVE_LINES: Readonly<Record<DiSCProfile, { introduced: readonly string[]; askAgain: string; doubts: readonly [string, string] }>> = {
  D: { introduced: ["Pode.", "Pode perguntar.", "Claro. Pergunta."], askAgain: "Não entendi. Pergunta de outro jeito.", doubts: ["Ainda não me convenceu.", "Continuo na mesma."] },
  I: { introduced: ["Claro, manda ver! 😄", "Pode sim, pergunta à vontade! 😊", "Opa, bora! Pode perguntar 😄"], askAgain: "Ih, me perdi aqui 😅 Pergunta de outro jeito?", doubts: ["Hmm, ainda estou na dúvida, viu? 😅", "Ai, não sei ainda... 🤔"] },
  S: { introduced: ["Claro, pode perguntar.", "Pode sim, fica à vontade.", "Claro! Pergunta o que você precisar."], askAgain: "Desculpa, não entendi bem. Pode perguntar de outro jeito?", doubts: ["Ainda fico com receio, sabe?", "Não sei... preciso pensar mais um pouco."] },
  C: { introduced: ["Sim, pode perguntar.", "Claro. Pode fazer as perguntas.", "Pode, sim. Eu respondo."], askAgain: "Não ficou claro para mim. Pode perguntar de outra forma?", doubts: ["Esse ponto ainda não está resolvido para mim.", "Ainda não tenho segurança para decidir."] },
};
// `applies` is the lead that has what the company does not serve. {valor} is the number of the case.
export const SALE_RESERVE_ANSWERS = {
  segment: { B2B: "É para a empresa em que eu trabalho.", B2C: "É para uso pessoal." },
  size: "Hoje são {valor}.",
  resale: { applies: "É para revender.", clear: "Não é para revenda, é para uso próprio." },
  budget: { number: "Posso gastar {valor}.", applies: "O valor é um problema para mim.", clear: "O valor não é um problema para mim." },
  delivery: { number: "Preciso receber em {valor}.", applies: "O prazo é um problema para mim.", clear: "O prazo não é um problema para mim." },
  other: { applies: "Sim, é o meu caso.", clear: "Não, não é o meu caso." },
  decider: "Quem decide é {valor}.",
} as const;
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
