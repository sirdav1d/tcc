export type LevelZeroFlashcard = {
  id: string;
  title: string;
  prompt: string;
  answer: string;
};

export type LevelZeroMatch = {
  id: string;
  prompt: string;
  answer: string;
};

export type LevelZeroMethodologyCard = {
  id: string;
  title: string;
  prompt: string;
  answer: string;
};

export const LEVEL_ZERO_FLASHCARDS: LevelZeroFlashcard[] = [
  {
    id: "disc-d",
    title: "DiSC D",
    prompt: "Dominância: decide rápido e valoriza objetividade.",
    answer:
      "Seja direto e mostre o impacto logo no início. Use perguntas objetivas e combine critérios de decisão. Evite rodeios, mas não atropele a escuta. Termine com um próximo passo claro e mensurável.",
  },
  {
    id: "disc-i",
    title: "DiSC I",
    prompt: "Influência: ganha energia com conexão e possibilidades.",
    answer:
      "Crie conexão antes de entrar em detalhes. Valorize ideias, exemplos e possibilidades concretas. Traga a conversa de volta ao objetivo quando ela dispersar. Feche combinados simples para manter avanço.",
  },
  {
    id: "disc-s",
    title: "DiSC S",
    prompt: "Estabilidade: busca segurança, ritmo calmo e confiança.",
    answer:
      "Construa confiança com ritmo calmo e previsível. Explique mudanças, riscos e próximos passos sem pressionar. Dê espaço para dúvidas e confirme se a pessoa se sente segura. Avance por pequenos acordos.",
  },
  {
    id: "disc-c",
    title: "DiSC C",
    prompt: "Conformidade: quer dados, critérios e clareza antes de avançar.",
    answer:
      "Leve dados, critérios e evidências verificáveis. Explique o processo com clareza e evite promessas vagas. Documente premissas, riscos e condições de decisão. Só pressione depois de validar confiança técnica.",
  },
];

export function buildLevelZeroMethodologyCards(): LevelZeroMethodologyCard[] {
  return [
    {
      id: "context",
      title: "1. Contexto",
      prompt: `Entenda o cenário antes de sugerir solução genérica.`,
      answer:
        "Comece entendendo o dia a dia do lead. Pergunte o que ele faz, como o processo funciona hoje e quem participa. Sem esse mapa, qualquer proposta vira chute.",
    },
    {
      id: "pain",
      title: "2. Problema",
      prompt: "Ajude o lead a explicar o problema com as próprias palavras.",
      answer:
        "Depois, ajude o lead a nomear o incômodo principal. Peça um exemplo recente e escute antes de sugerir solução. Procure entender o que atrapalha a rotina.",
    },
    {
      id: "impact",
      title: "3. Consequência",
      prompt: "Mostre por que esse problema merece atenção agora.",
      answer:
        "Quando o problema ficar claro, investigue o efeito dele. Pergunte o que acontece se nada mudar e quem sente a consequência. O objetivo é mostrar importância sem forçar urgência.",
    },
    {
      id: "fit",
      title: "4. Encaixe",
      prompt: "Confirme se faz sentido continuar a conversa.",
      answer:
        "Compare o que o lead contou com o que sua empresa consegue resolver bem. Se ainda faltar informação, pergunte. Uma boa conversa avança com cuidado, não com pressa.",
    },
    {
      id: "authority",
      title: "5. Decisão",
      prompt: "Entenda se está falando com o decisor.",
      answer:
        "Pergunte se mais alguém participa da tomada de decisão, quais critérios importam e quais dúvidas ainda travam o avanço. Registre essas respostas no CRM para não perder esse contexto.",
    },
    {
      id: "next-step",
      title: "6. Próximo passo",
      prompt: "Termine com um combinado claro e fácil de cumprir.",
      answer:
        "Recapitule o problema, a consequência e o motivo de continuar. Depois defina o próximo passo com responsável, data e objetivo claro. Assim o lead sabe exatamente o que vai acontecer.",
    },
  ];
}

export const LEVEL_ZERO_MATCHES: LevelZeroMatch[] = [
  {
    id: "authority",
    prompt: "Quem decide ou influencia a compra?",
    answer: "Autoridade",
  },
  {
    id: "pain",
    prompt: "Qual problema tem impacto operacional ou financeiro?",
    answer: "Dor",
  },
  {
    id: "timing",
    prompt: "Quando a empresa precisa resolver isso?",
    answer: "Timing",
  },
  {
    id: "nextStep",
    prompt: "Qual compromisso concreto ficou combinado?",
    answer: "Próximo passo",
  },
];

export const LEVEL_ZERO_MATCH_OPTIONS = [
  "Autoridade",
  "Dor",
  "Timing",
  "Próximo passo",
] as const;

export function scoreLevelZeroMatches(answers: Record<string, string>) {
  return LEVEL_ZERO_MATCHES.filter((match) => answers[match.id] === match.answer).length;
}
