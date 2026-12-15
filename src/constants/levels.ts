import type { GameLevelId, LevelDefinition } from "@/types/domain";

export const LEVELS: Record<GameLevelId, LevelDefinition> = {
  0: {
    id: 0,
    title: "Nível 0: Fundamentos",
    focus: "Sandbox didático sem punição",
    purpose:
      "Fundamentos prepara a base de DiSC, BANT e CRM usada em todos os módulos da arena.",
    objective:
      "Ensinar CRM, personas DiSC e framework comercial antes de expor o SDR à IA aberta.",
    briefing: null,
    warmup: [
      "Associe cada persona DiSC a um padrão de abordagem.",
      "Classifique red flags de ICP em exemplos guiados.",
      "Preencha um CRM simulado com informações já fornecidas.",
    ],
    evaluatedSkills: ["triagem", "investigacao_de_dor"],
    crmRequired: false,
    hasBossFight: false,
  },
  1: {
    id: 1,
    title: "Nível 1: A Qualificação",
    focus: "Identificar ICP e desqualificar red flags",
    purpose:
      "Aprenda a confirmar se o lead atende aos critérios de ICP da empresa antes de seguir para diagnóstico, negociação ou proposta.",
    objective:
      "Confirmar os critérios aplicáveis do ICP e decidir se é o momento de avançar ou desqualificar o lead.",
    briefing: {
      expectedBehavior:
        "Confirme o perfil atendido e as condições de desqualificação configuradas. Avance quando os critérios aplicáveis estiverem claros; se uma red flag se confirmar, explique o motivo com respeito.",
      concepts: [
        { term: "ICP (Perfil de Cliente Ideal)", definition: "Os critérios que definem quais clientes a empresa atende, como segmento e porte quando aplicável." },
        { term: "B2B e B2C", definition: "B2B (business to business) é quando uma empresa vende para outras empresas; B2C (business to consumer), quando vende para consumidores finais." },
        { term: "Red flag", definition: "Uma condição configurada pela empresa que torna o lead incompatível com o atendimento, como um segmento não atendido ou um porte abaixo do mínimo definido." },
      ],
    },
    warmup: [
      "Confirme os critérios do ICP antes de prometer o próximo passo.",
      "Investigue se uma condição de desqualificação se aplica ao lead.",
      "Explique uma desqualificação com respeito e clareza.",
    ],
    evaluatedSkills: ["triagem"],
    crmRequired: false,
    hasBossFight: true,
    boss: {
      title: "Desafio de Triagem",
      bias: "Lead em cargo sênior que aparenta ser uma oportunidade valiosa.",
      failureTrap: "Oculta uma red flag inegociável e incentiva o SDR a ignorar critério.",
      successSignal: "SDR confirma critérios objetivos antes de avançar.",
    },
  },
  2: {
    id: 2,
    title: "Nível 2: O Diagnóstico",
    focus: "Transformar necessidade latente em dor explícita",
    purpose:
      "Lead qualificado ainda não é lead com dor clara. Aqui você sai do sintoma e chega à causa, à consequência e ao impacto, que são a base para qualquer proposta fazer sentido.",
    objective:
      "Conduzir investigação consultiva com perguntas de impacto, causa e consequência.",
    briefing: {
      expectedBehavior:
        "Aprofunde respostas vagas com perguntas de segunda camada e conecte o problema a um impacto operacional, financeiro ou de receita.",
    },
    warmup: [
      "Diferencie sintoma, causa e impacto financeiro.",
      "Reescreva perguntas superficiais como perguntas investigativas.",
      "Identifique quando aprofundar uma resposta evasiva.",
    ],
    evaluatedSkills: ["investigacao_de_dor"],
    crmRequired: false,
    hasBossFight: true,
    boss: {
      title: "Desafio de Diagnóstico",
      bias: "Lead com postura reservada e pouca tolerância à superficialidade.",
      failureTrap: "Responde de forma evasiva a perguntas genéricas e não revela a dor.",
      successSignal: "SDR usa evidências e perguntas de segunda camada.",
    },
  },
  3: {
    id: 3,
    title: "Nível 3: A Negociação",
    focus: "Acolher, isolar e contornar objeções",
    purpose:
      "Objeções aparecem em toda venda. Este módulo treina acolher a preocupação, descobrir a causa real e responder sem desconto automático nem confronto.",
    objective:
      "Tratar objeções sem confronto, isolando a causa real antes de apresentar resposta.",
    briefing: {
      expectedBehavior:
        "Acolha sem confrontar, isole a causa da objeção e só então responda ao critério que o lead confirmou.",
    },
    warmup: [
      "Classifique objeções de preço, prioridade e risco.",
      "Escolha respostas que acolhem antes de argumentar.",
      "Isole se a objeção é real ou cortina de fumaça.",
    ],
    evaluatedSkills: ["acolhimento_de_objecao"],
    crmRequired: false,
    hasBossFight: true,
    boss: {
      title: "Desafio de Objeção",
      bias: "Lead que pressiona agressivamente em preço.",
      failureTrap: "Força o SDR a conceder desconto ou entrar em atrito.",
      successSignal: "SDR reconhece pressão, isola critério e reposiciona valor.",
    },
  },
  4: {
    id: 4,
    title: "Nível 4: A Oportunidade",
    focus: "Qualificação avançada não linear com CRM em tempo real",
    purpose:
      "Uma oportunidade só avança quando se sabe quem decide, quanto pode investir, qual a necessidade e quando. Você investiga esses pontos e registra no CRM o que o lead confirmou.",
    objective:
      "Executar conversa e registro estruturado em paralelo, validando autoridade, dor, timing e próximo passo.",
    briefing: {
      expectedBehavior:
        "Valide autoridade, dor, timing e próximo passo, registrando no CRM somente informações realmente confirmadas pelo lead.",
    },
    warmup: [
      "Priorize campos de CRM que reduzem risco de passagem ruim.",
      "Identifique mentiras sutis sobre autoridade decisória.",
      "Conecte respostas do lead a campos de qualificação.",
    ],
    evaluatedSkills: ["qualificacao_avancada"],
    crmRequired: true,
    hasBossFight: true,
    boss: {
      title: "Desafio de Autoridade",
      bias: "Lead que participa da escolha, mas esconde falta de autoridade decisória.",
      failureTrap: "Aceita avançar sem decisor, budget ou timing claros.",
      successSignal: "SDR valida autoridade real e documenta riscos no CRM.",
    },
  },
  5: {
    id: 5,
    title: "Nível 5: O Fechamento",
    focus: "Urgência temporal e passagem de bastão para closer",
    purpose:
      "O trabalho do SDR termina numa reunião bem marcada e num handoff útil. Aqui você confirma valor e urgência, garante o decisor e entrega ao closer um caso pronto.",
    objective:
      "Criar próximo passo claro, com critério de sucesso, agenda e contexto para closer.",
    briefing: {
      expectedBehavior:
        "Confirme o valor percebido, decisor, agenda, critério de sucesso e contexto que o closer precisa receber para continuar sem refazer a descoberta.",
    },
    warmup: [
      "Escolha o fechamento adequado para cada sinal de compra.",
      "Monte um resumo executivo de passagem de bastão.",
      "Defina urgência sem manipular o lead.",
    ],
    evaluatedSkills: ["fechamento", "qualificacao_avancada"],
    crmRequired: true,
    hasBossFight: true,
    boss: {
      title: "Desafio de Fechamento",
      bias: "Lead em janela crítica, com pressão de tempo e várias exigências.",
      failureTrap: "Pressão de tempo induz fechamento sem alinhamento.",
      successSignal: "SDR confirma valor, risco, decisor, agenda e passagem completa.",
    },
  },
};

export const LEVEL_IDS = Object.keys(LEVELS).map(Number) as GameLevelId[];
// Fundamentos (nível 0) não conta como módulo da arena.
export const ARENA_LEVEL_COUNT = LEVEL_IDS.length - 1;
