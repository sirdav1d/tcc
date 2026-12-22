import type { LearningCard, LearningQuestion, LevelZeroLeadDraft, LevelZeroStep } from "@/types/level-zero";

export const LEVEL_ZERO_STEPS: LevelZeroStep[] = ["sdr", "disc", "discCards", "methodologyCards", "crmIntro", "leadForm", "practice", "completion"];

export const LEVEL_ZERO_TABS = [
  { value: "sdr", label: "Papel do SDR", steps: ["sdr"] },
  { value: "disc", label: "DiSC", steps: ["disc", "discCards"] },
  { value: "methodologyCards", label: "BANT", steps: ["methodologyCards"] },
  { value: "crmIntro", label: "CRM", steps: ["crmIntro", "leadForm"] },
  { value: "practice", label: "Prática", steps: ["practice", "completion"] },
] satisfies Array<{ value: LevelZeroStep; label: string; steps: LevelZeroStep[] }>;

export const LEVEL_ZERO_CARD_LABELS: Record<string, { letter: string; title: string; subtitle?: string; illustration?: string }> = {
  "disc-d": { letter: "D", title: "Dominância", illustration: "/illustrations/disc-characters/dominancia.webp" },
  "disc-i": { letter: "I", title: "Influência", illustration: "/illustrations/disc-characters/influencia.webp" },
  "disc-s": { letter: "S", title: "Estabilidade", illustration: "/illustrations/disc-characters/estabilidade-loiro.webp" },
  "disc-c": { letter: "C", title: "Conformidade", illustration: "/illustrations/disc-characters/conformidade.webp" },
  budget: { letter: "B", title: "Orçamento", subtitle: "Budget", illustration: "/illustrations/bant/orcamento.webp" },
  authority: { letter: "A", title: "Autoridade", subtitle: "Authority", illustration: "/illustrations/bant/autoridade.webp" },
  need: { letter: "N", title: "Necessidade", subtitle: "Need", illustration: "/illustrations/bant/necessidade.webp" },
  timing: { letter: "T", title: "Prazo", subtitle: "Timing", illustration: "/illustrations/bant/prazo.webp" },
};

export const LEVEL_ZERO_FOUNDATIONS_SUMMARY = {
  disc: [
    { profile: "D", title: "Dominância", summary: "Prefere objetividade e foco em resultados." },
    { profile: "I", title: "Influência", summary: "Valoriza diálogo, entusiasmo e troca de ideias." },
    { profile: "S", title: "Estabilidade", summary: "Prefere calma, confiança e mudanças explicadas." },
    { profile: "C", title: "Conformidade", summary: "Valoriza dados, clareza e decisões fundamentadas." },
  ],
  bant: [
    { letter: "B", title: "Orçamento", summary: "Quanto pode investir e como o valor será definido." },
    { letter: "A", title: "Autoridade", summary: "Quem participa da escolha e aprova a compra." },
    { letter: "N", title: "Necessidade", summary: "Qual problema precisa ser resolvido e seu impacto." },
    { letter: "T", title: "Prazo", summary: "Quando a solução é necessária e por quê." },
  ],
  crm: "Registre só o que o lead confirmou e mantenha as pendências explícitas.",
} as const;

export const LEVEL_ZERO_FLASHCARDS: LearningCard[] = [
  {
    id: "disc-d",
    title: "DiSC D",
    prompt: "Dominância: prefere conversas objetivas, com foco no resultado.",
    answer:
      "Faça perguntas curtas sobre o problema e o resultado que a pessoa busca. Confirme a prioridade e combine o próximo passo.",
  },
  {
    id: "disc-i",
    title: "DiSC I",
    prompt: "Influência: valoriza diálogo, entusiasmo e troca de ideias.",
    answer:
      "Dê espaço para a pessoa falar. Mostre interesse nas ideias e retome o objetivo da conversa quando necessário.",
  },
  {
    id: "disc-s",
    title: "DiSC S",
    prompt: "Estabilidade: prefere calma, confiança e mudanças bem explicadas.",
    answer:
      "Converse sem pressa. Explique o próximo passo, acolha as dúvidas e confirme se a pessoa está confortável para avançar.",
  },
  {
    id: "disc-c",
    title: "DiSC C",
    prompt: "Conformidade: valoriza informações claras e decisões bem fundamentadas.",
    answer:
      "Apresente dados e explique de onde vêm. Esclareça as dúvidas e dê tempo para a pessoa analisar antes de decidir.",
  },
];

export const LEVEL_ZERO_METHODOLOGY_CARDS: LearningCard[] = [
    {
      id: "budget",
      title: "B: Budget / Orçamento",
      prompt: "Indica quanto a empresa pode investir e como esse valor será definido.",
      answer:
        "“Vocês já reservaram algum valor para essa compra?” “Se a verba ainda estiver em aberto, como pretendem definir o orçamento?”",
    },
    {
      id: "authority",
      title: "A: Authority / Autoridade",
      prompt: "Identifica quem participa da escolha e quem tem poder para aprovar a contratação.",
      answer:
        "“Além de você, quem vai avaliar a solução?” “Quem autoriza a contratação e precisa participar da próxima conversa?”",
    },
    {
      id: "need",
      title: "N: Need / Necessidade",
      prompt: "Esclarece o problema que o cliente precisa resolver e o impacto dele no trabalho da equipe.",
      answer:
        "“Em que parte da rotina o problema aparece?” “Como ele afeta o tempo da equipe ou a qualidade das entregas?”",
    },
    {
      id: "timing",
      title: "T: Timing / Prazo",
      prompt: "Define quando o cliente precisa resolver o problema e o que torna esse prazo importante.",
      answer:
        "“Em que data a solução precisa estar em uso?” “Qual entrega ou mudança depende desse prazo?”",
    },
];

const bantOptions = [
  { value: "budget", label: "B: Orçamento" },
  { value: "authority", label: "A: Autoridade" },
  { value: "need", label: "N: Necessidade" },
  { value: "timing", label: "T: Prazo" },
];

export const LEVEL_ZERO_MATCHES: LearningQuestion[] = [
  {
    id: "budget",
    prompt: "‘Ainda não temos verba definida; o investimento será avaliado.’ Qual critério está pendente?",
    answer: "budget",
    explanation: "O orçamento ainda não foi confirmado. Registre a pendência; não substitua pelo preço do produto.",
    options: bantOptions,
  },
  {
    id: "authority",
    prompt: "‘Eu recomendo a solução, mas quem assina é a diretora.’ O que você descobriu?",
    answer: "authority",
    explanation: "Você identificou quem recomenda e quem aprova. Ser gerente não significa ter autoridade final.",
    options: bantOptions,
  },
  {
    id: "need",
    prompt: "Qual critério identifica o problema do possível cliente e suas consequências?",
    answer: "need",
    explanation: "É uma necessidade com impacto concreto, que precisa ter encaixe com a solução oferecida.",
    options: bantOptions,
  },
  {
    id: "timing",
    prompt: "‘Precisamos melhorar antes da contratação da equipe no próximo trimestre.’ Qual critério isso esclarece?",
    answer: "timing",
    explanation: "Há um prazo ligado a um evento da empresa. Ele é diferente da data da próxima reunião.",
    options: bantOptions,
  },
  {
    id: "disc",
    prompt: "O lead pede dados e critérios antes de decidir. Como adaptar a conversa?",
    answer: "adapt",
    explanation: "Essa preferência lembra o perfil C: ofereça evidências verificáveis e confirme critérios, mantendo a escuta sem rotular a pessoa.",
    options: [
      { value: "pressure", label: "Acelerar a decisão com pressão" },
      { value: "adapt", label: "Apresentar evidências e confirmar critérios" },
      { value: "promise", label: "Garantir resultado sem dados" },
    ],
  },
  {
    id: "handoff",
    prompt: "Há uma dor real, mas faltam orçamento e aprovação. O que o SDR registra e combina?",
    answer: "confirm",
    explanation: "O SDR qualifica e prepara a continuidade para o closer, que conduz o fechamento. Registre fatos e lacunas e combine responsável, data e objetivo; não declare a compra aprovada.",
    options: [
      { value: "qualified", label: "Marcar como venda aprovada pelo cargo do contato" },
      { value: "discard", label: "Descartar automaticamente porque o orçamento não foi informado" },
      { value: "confirm", label: "Registrar pendências e combinar reunião com quem aprova" },
    ],
  },
];

export const LEVEL_ZERO_LEAD_FIELDS: Array<{
  field: keyof LevelZeroLeadDraft;
  label: string;
  question: string;
  hint?: string;
}> = [
  { field: "company", label: "Empresa", question: "Qual é a empresa do possível cliente?" },
  { field: "contactName", label: "Contato", question: "Com quem você está conversando?", hint: "Anote o nome do contato; o cargo aparece na decisão de compra." },
  { field: "budget", label: "Orçamento", question: "O que você sabe sobre o orçamento?", hint: "Se o valor não foi definido, registre essa pendência. Não invente um valor." },
  { field: "authority", label: "Decisão de compra", question: "Quem aprova a compra?", hint: "Diferencie quem recomenda a solução de quem aprova o investimento." },
  { field: "timing", label: "Prazo", question: "Até quando a empresa precisa resolver o problema?", hint: "Registre o prazo e o motivo. A data da reunião é outra informação." },
  { field: "pain", label: "Problema", question: "Qual problema precisa ser resolvido?", hint: "Registre também o efeito desse problema no dia a dia." },
  { field: "nextStep", label: "Próximo passo", question: "Qual é o próximo passo combinado?", hint: "Anote quem fará o quê, quando e com qual objetivo." },
];
