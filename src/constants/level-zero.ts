import type { LearningCard, LearningQuestion, LevelZeroLeadDraft } from "@/types/level-zero";

export const LEVEL_ZERO_FLASHCARDS: LearningCard[] = [
  {
    id: "disc-d",
    title: "DiSC D",
    prompt: "Dominância: prefere objetividade e foco no resultado.",
    answer:
      "Vá direto ao problema. Faça uma pergunta por vez, escute a resposta e combine o próximo passo.",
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
      prompt: "Existe capacidade de investimento? Como o orçamento será definido?",
      answer:
        "Pergunte: ‘Como vocês definem o investimento para resolver esse problema?’ Registre o valor ou o processo de aprovação. Se o lead não souber, marque como não confirmado e combine como descobrir. O ticket do produto não é o orçamento do cliente.",
    },
    {
      id: "authority",
      title: "A: Authority / Autoridade",
      prompt: "Quem recomenda, quem influencia e quem aprova a compra?",
      answer:
        "Pergunte: ‘Além de você, quem participa da decisão e quem aprova o investimento?’ Cargo alto não garante poder de compra. Registre o papel de cada pessoa e combine como incluir quem falta na próxima conversa.",
    },
    {
      id: "need",
      title: "N: Need / Necessidade",
      prompt: "Que problema real existe e qual é seu impacto?",
      answer:
        "Pergunte: ‘O que está difícil hoje? Pode dar um exemplo e explicar o impacto?’ Confirme a dor antes de sugerir solução. Compare a necessidade com o que sua empresa resolve; quando não houver encaixe, desqualifique com respeito.",
    },
    {
      id: "timing",
      title: "T: Timing / Prazo",
      prompt: "Quando precisa resolver e o que justifica esse prazo?",
      answer:
        "Pergunte: ‘Até quando precisam resolver e o que acontece se atrasar?’ Diferencie prazo de compra da data da próxima reunião. Não invente urgência. Ao encerrar, combine responsável, data e objetivo, levando as pendências do BANT.",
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
  { field: "contactName", label: "Contato", question: "Com quem você está conversando?", hint: "Anote o nome e o cargo da pessoa." },
  { field: "authority", label: "Decisão de compra", question: "Quem aprova a compra?", hint: "Diferencie quem recomenda a solução de quem aprova o investimento." },
  { field: "pain", label: "Problema", question: "Qual problema precisa ser resolvido?", hint: "Registre também o efeito desse problema no dia a dia." },
  { field: "budget", label: "Orçamento", question: "O que você sabe sobre o orçamento?", hint: "Se o valor não foi definido, registre essa pendência. Não invente um valor." },
  { field: "timing", label: "Prazo", question: "Até quando a empresa precisa resolver o problema?", hint: "Registre o prazo e o motivo. A data da reunião é outra informação." },
  { field: "nextStep", label: "Próximo passo", question: "Qual é o próximo passo combinado?", hint: "Anote quem fará o quê, quando e com qual objetivo." },
];
