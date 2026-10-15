import type {
  ConversationStage,
  LandingLevelPresentation,
} from "@/types/landing";

export const LANDING_SUPPORTING_COPY =
  "Transforme o método comercial da empresa em simulações avaliadas, acompanhe a evolução por competência e saiba quem está pronto para conversar com clientes reais.";

export const LANDING_NAV_ITEMS = [
  { href: "/#como-funciona", label: "Como funciona" },
  { href: "/#simulacao", label: "Simulação" },
  { href: "/#trilha", label: "Trilha" },
] as const;

export const LEADERSHIP_METRICS = [
  { label: "Vendedores ativos", value: "12", detail: "3 iniciaram este mês" },
  { label: "Prontos para começar", value: "7", detail: "58% da equipe" },
  { label: "Tempo médio", value: "12 dias", detail: "18% mais rápido" },
] as const;

export const LANDING_PROCESS_STEPS = [
  { order: "01", title: "Treinar", description: "Praticar cenários alinhados à empresa." },
  { order: "02", title: "Acompanhar", description: "Observar progresso e consistência." },
  { order: "03", title: "Avaliar", description: "Comparar com critérios claros." },
  { order: "04", title: "Decidir", description: "Saber quem pode avançar." },
] as const;

export const LANDING_LEVELS = [
  {
    levelId: 0,
    visual: "fundamentals",
    reverse: false,
    decision: "Domine a base antes da pressão.",
    context: "Revise método, CRM e perfis comerciais em um sandbox guiado.",
  },
  {
    levelId: 1,
    visual: "qualification",
    reverse: true,
    decision: "Separe oportunidade de distração.",
    context: "Confirme ICP e identifique red flags antes de avançar.",
  },
  {
    levelId: 2,
    visual: "pain-map",
    reverse: false,
    decision: "Transforme sintoma em impacto.",
    context: "Conecte causa, consequência e prioridade comercial.",
  },
  {
    levelId: 3,
    visual: "objection-shield",
    reverse: true,
    decision: "Entenda a objeção antes de responder.",
    context: "Acolha, isole a causa e trate o critério confirmado.",
  },
  {
    levelId: 4,
    visual: "labyrinth",
    reverse: false,
    decision: "Converse e registre sem perder o contexto.",
    context: "Qualifique autoridade, timing e próximo passo com o CRM em paralelo.",
  },
  {
    levelId: 5,
    visual: "closing",
    reverse: true,
    decision: "Entregue uma passagem de bastão completa.",
    context: "Confirme valor, agenda e o contexto que o closer precisa receber.",
  },
] as const satisfies readonly LandingLevelPresentation[];

export const CONVERSATION_STAGES: readonly ConversationStage[] = [
  {
    delayMs: 900,
    visibleMessageCount: 1,
    typing: false,
    patience: 72,
    feedbackVisible: false,
  },
  {
    delayMs: 700,
    visibleMessageCount: 1,
    typing: true,
    patience: 72,
    feedbackVisible: false,
  },
  {
    delayMs: 1100,
    visibleMessageCount: 2,
    typing: false,
    patience: 72,
    feedbackVisible: false,
  },
  {
    delayMs: 700,
    visibleMessageCount: 2,
    typing: false,
    patience: 78,
    feedbackVisible: false,
  },
  {
    delayMs: 1000,
    visibleMessageCount: 2,
    typing: false,
    patience: 78,
    feedbackVisible: true,
  },
  {
    delayMs: 1800,
    visibleMessageCount: 3,
    typing: false,
    patience: 78,
    feedbackVisible: true,
  },
] as const;

export const CONVERSATION_MESSAGES = [
  {
    speaker: "Cliente",
    side: "lead",
    text: "Já tentamos algo parecido e não funcionou.",
  },
  {
    speaker: "Vendedor",
    side: "seller",
    text: "O que impediu o resultado na tentativa anterior?",
  },
  {
    speaker: "Cliente",
    side: "lead",
    text: "A equipe não incorporou o processo no dia a dia.",
  },
] as const;

export const CONVERSATION_FEEDBACK = {
  title: "Boa investigação",
  detail: "Você acolheu a objeção antes de responder.",
} as const;
