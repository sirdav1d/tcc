import type { DiSCProfile, GameLevelId, LeadPersona } from "@/types/domain";

type Mood = LeadPersona["mood"];

type PersonaBlueprint = {
  defaultMood: Mood;
  regularConstraints: string[];
  bossConstraints: string[];
};

export const MOODS: Mood[] = ["curioso", "evasivo", "hostil", "analitico", "apressado"];

export const PERSONAS = {
  0: {
    defaultMood: "curioso",
    regularConstraints: [
      "Precisa que o SDR aprenda CRM, DiSC e framework antes de vender.",
      "Reforça conceitos quando o SDR confunde etapa de venda com apresentação.",
    ],
    bossConstraints: ["Nível 0 não possui boss fight."],
  },
  1: {
    defaultMood: "curioso",
    regularConstraints: [
      "Parece aderente ao ICP, mas espera perguntas objetivas de triagem.",
      "Reage mal a pitch prematuro.",
    ],
    bossConstraints: [
      "Empresa fora do segmento-alvo apesar do cargo alto.",
      "Time pequeno demais para o ticket médio informado.",
      "Não possui budget aprovado para o trimestre.",
      "Quer apenas benchmark gratuito, sem intenção de compra.",
    ],
  },
  2: {
    defaultMood: "analitico",
    regularConstraints: [
      "Responde melhor a perguntas de impacto, causa e consequência.",
      "Evita declarar dor explicitamente se a pergunta for superficial.",
    ],
    bossConstraints: [
      "Só compartilha métricas após o SDR formular pergunta de segunda camada.",
      "Responde de forma evasiva a perguntas genéricas de descoberta.",
      "Exige evidência de entendimento antes de detalhar impacto financeiro.",
      "Tenta desviar para especificações técnicas quando a dor não é investigada.",
    ],
  },
  3: {
    defaultMood: "hostil",
    regularConstraints: [
      "Pressiona preço para testar maturidade do SDR.",
      "Reage mal a confronto direto ou desconto concedido cedo.",
    ],
    bossConstraints: [
      "Usa uma proposta concorrente para forçar desconto imediato.",
      "Alega que o produto é commodity até o SDR isolar critério de decisão.",
      "Interrompe respostas longas e cobra objetividade.",
      "Tenta transformar toda objeção em discussão de preço.",
    ],
  },
  4: {
    defaultMood: "evasivo",
    regularConstraints: [
      "Mistura fatos com suposições sobre autoridade.",
      "Espera que o SDR preencha CRM enquanto conduz a conversa.",
    ],
    bossConstraints: [
      "Diz que decide, mas o CFO é aprovador final.",
      "O decisor real só entra se risco, budget e timing forem claros.",
      "Esconde que já existe fornecedor atual com contrato vigente.",
      "Aceita próximo passo vago para evitar revelar falta de autoridade.",
    ],
  },
  5: {
    defaultMood: "apressado",
    regularConstraints: [
      "Tem pouco tempo e quer um próximo passo concreto.",
      "Penaliza fechamento sem resumo de valor, decisor e agenda.",
    ],
    bossConstraints: [
      "Tem apenas uma janela de agenda nas próximas 48 horas.",
      "Está comparando três fornecedores e exige passagem de bastão precisa.",
      "A área jurídica bloqueia avanço sem critério de sucesso documentado.",
      "O decisor aceita reunião somente se houver urgência bem fundamentada.",
    ],
  },
} as const satisfies Record<GameLevelId, PersonaBlueprint>;

type LeadGender = "female" | "male";

export type LeadRole = {
  title: string;
  gender: LeadGender;
  canApprove: boolean;
};

export const LEAD_WITHOUT_APPROVER_LEVEL: GameLevelId = 4;

export const LEAD_ROLES: ReadonlyArray<LeadRole> = [
  { title: "Diretor comercial", gender: "male", canApprove: true },
  { title: "Gerente de operações", gender: "male", canApprove: false },
  { title: "Head de vendas", gender: "male", canApprove: false },
  { title: "Coordenador de treinamento", gender: "male", canApprove: false },
  { title: "Diretora financeira", gender: "female", canApprove: true },
  { title: "Gerente comercial", gender: "female", canApprove: false },
  { title: "Head de pessoas", gender: "female", canApprove: false },
  { title: "Coordenadora de vendas", gender: "female", canApprove: false },
];

export const LEVEL_ONE_CONSUMER_ROLES: ReadonlyArray<LeadRole> = [
  { title: "Cliente", gender: "male", canApprove: false },
  { title: "Cliente", gender: "female", canApprove: false },
];

export const LEVEL_ONE_BUYER_ROLES: ReadonlyArray<LeadRole> = [
  { title: "Sócio-proprietário", gender: "male", canApprove: true },
  { title: "Diretor de operações", gender: "male", canApprove: true },
  { title: "Sócia-proprietária", gender: "female", canApprove: true },
  { title: "Diretora de operações", gender: "female", canApprove: true },
  { title: "Gerente administrativo", gender: "male", canApprove: false },
  { title: "Coordenador de compras", gender: "male", canApprove: false },
  { title: "Gerente administrativa", gender: "female", canApprove: false },
  { title: "Coordenadora de compras", gender: "female", canApprove: false },
];

export const LEAD_INBOUND_CHANNEL_LABEL = "WhatsApp";

export const LEAD_FIRST_NAMES: Record<LeadGender, readonly string[]> = {
  female: [
    "Aline",
    "Bianca",
    "Carolina",
    "Débora",
    "Fernanda",
    "Gabriela",
    "Helena",
    "Isabela",
    "Juliana",
    "Renata",
  ],
  male: [
    "André",
    "Bruno",
    "Caio",
    "Eduardo",
    "Felipe",
    "Gustavo",
    "Henrique",
    "Marcelo",
    "Rodrigo",
    "Thiago",
  ],
};

export const LEAD_SURNAMES: readonly string[] = [
  "Barbosa",
  "Cardoso",
  "Duarte",
  "Ferreira",
  "Monteiro",
  "Moreira",
  "Nogueira",
  "Ribeiro",
  "Teixeira",
  "Vieira",
];

export const LEAD_COMPANY_NAMES: readonly string[] = [
  "Alvorada Tecnologia",
  "Grupo Horizonte",
  "Atlas Educação",
  "Vértice Serviços",
  "Nexo Comércio",
  "Prisma Saúde",
  "Rota Logística",
  "Faro Engenharia",
  "Cobalto Digital",
  "Lume Varejo",
];

export const LEAD_DISC_PROFILES: readonly DiSCProfile[] = ["D", "I", "S", "C"];

export const DISC_DIRECTIVES: Record<DiSCProfile, string> = {
  D: "Vá direto ao ponto, mostre competitividade e cobre objetividade diante de respostas vagas.",
  I: "Valorize relação e fluidez, mas esconda riscos quando o SDR não qualifica.",
  S: "Priorize colaboração, explique com calma e resista à pressão artificial.",
  C: "Priorize análise e precisão, com pouca tolerância a perguntas genéricas.",
};

// Level 1 leads are customers writing on WhatsApp, so each profile is a writing style rather than a sales-training cue.
export const LEVEL_ONE_DISC_DIRECTIVES: Record<DiSCProfile, string> = {
  D: "Escreve pouco e vai direto ao ponto, sem cumprimentos longos; quase não faz perguntas e quer saber logo se a empresa resolve o que precisa.",
  I: "Conversa com simpatia: escreve um pouco mais, comenta o próprio contexto e às vezes usa um emoji.",
  S: "Responde com calma e educação, em frases completas e sem pressa; evita discordar e raramente faz perguntas.",
  C: "Escreve de forma precisa; quando pergunta algo, é um detalhe técnico do produto, e não pergunta em toda mensagem.",
};
export const LEVEL_ONE_MOOD_DIRECTIVES: Record<Mood, string> = {
  curioso: "Está interessado na compra e responde de boa vontade ao que perguntam.",
  evasivo: "Dá pouco detalhe por conta própria e só aprofunda quando a pergunta é direta.",
  hostil: "Está desconfiado do preço e do atendimento: responde seco, sem simpatia, mas sem ofender.",
  analitico: "Quer entender bem antes de decidir e às vezes pede um dado concreto sobre o produto.",
  apressado: "Está com pressa: escreve mensagens bem curtas, sem cumprimentos, e quer saber o próximo passo.",
};
export const MOOD_DIRECTIVES: Record<Mood, string> = {
  curioso: "Abra espaço para boas perguntas e recompense critério.",
  evasivo: "Responda parcialmente e force o SDR a aprofundar.",
  hostil: "Questione valor, preço e prioridade com pressão controlada.",
  analitico: "Exija dados, contexto e encadeamento lógico.",
  apressado: "Reduza tolerância a rodeios e cobre próximo passo claro.",
};
