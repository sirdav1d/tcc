import type { GameLevelId, GamePhase, LevelDefinition } from "@/types/domain";

export const LEVELS: Record<GameLevelId, LevelDefinition> = {
  0: {
    id: 0,
    title: "Nível 0: Fundamentos",
    focus: "Sandbox didático sem punição",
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
    title: "Nível 1: Triagem",
    focus: "Identificar ICP e desqualificar red flags",
    objective:
      "Treinar perguntas iniciais que confirmam aderência ao ICP sem desperdiçar ciclos com leads inviáveis.",
    briefing: {
      scenario:
        "Você iniciou contato com Marina, gerente comercial de uma empresa B2B. Antes de avançar, precisa confirmar porte, operação comercial e aderência ao ICP.",
      example: {
        seller:
          "Marina, para entender se vale aprofundarmos: quantas pessoas atuam hoje no time comercial e como vocês treinam novos SDRs?",
        lead:
          "Somos 18 pessoas em vendas e cada gestor acaba treinando o próprio time de um jeito.",
      },
      expectedBehavior:
        "Faça perguntas objetivas de triagem, confirme os critérios do ICP e desqualifique com respeito se encontrar uma red flag.",
    },
    warmup: [
      "Escolha a primeira pergunta de triagem.",
      "Identifique sinais de empresa fora do ICP.",
      "Decida quando desqualificar com respeito.",
    ],
    evaluatedSkills: ["triagem"],
    crmRequired: false,
    hasBossFight: true,
    boss: {
      title: "O Canto da Sereia",
      bias: "Lead sênior, carismático e aparentemente valioso.",
      failureTrap: "Oculta uma red flag inegociável e incentiva o SDR a ignorar critério.",
      successSignal: "SDR confirma critérios objetivos antes de avançar.",
    },
  },
  2: {
    id: 2,
    title: "Nível 2: Dor",
    focus: "Transformar necessidade latente em dor explícita",
    objective:
      "Conduzir investigação consultiva com perguntas de impacto, causa e consequência.",
    briefing: {
      scenario:
        "Marina afirma apenas que o onboarding comercial demora muito. Sua tarefa é sair do sintoma e descobrir causa, consequência e impacto mensurável.",
      example: {
        seller:
          "Quando o onboarding atrasa, o que muda na meta do time e quanto tempo o gestor perde acompanhando cada novo SDR?",
        lead:
          "A rampagem passa de três meses e os gestores deixam de acompanhar oportunidades para corrigir o básico.",
      },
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
      title: "Lead de Gelo",
      bias: "Persona analítica, reservada e pouco tolerante à superficialidade.",
      failureTrap: "Encerra o chat quando recebe perguntas genéricas.",
      successSignal: "SDR usa evidências e perguntas de segunda camada.",
    },
  },
  3: {
    id: 3,
    title: "Nível 3: O Escudo",
    focus: "Acolher, isolar e contornar objeções",
    objective:
      "Tratar objeções sem confronto, isolando a causa real antes de apresentar resposta.",
    briefing: {
      scenario:
        "Depois de ouvir a proposta, Marina diz que treinamento não é prioridade agora. Você precisa entender a objeção real antes de responder.",
      example: {
        seller:
          "Entendo. Quando você diz que não é prioridade, pesa mais o orçamento, o momento do time ou a dúvida sobre o resultado?",
        lead:
          "O maior receio é mobilizar os gestores e terminar com mais uma iniciativa que ninguém usa.",
      },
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
      title: "O Comprador Hostil",
      bias: "Perfil dominante que pressiona agressivamente em preço.",
      failureTrap: "Força o SDR a conceder desconto ou entrar em atrito.",
      successSignal: "SDR reconhece pressão, isola critério e reposiciona valor.",
    },
  },
  4: {
    id: 4,
    title: "Nível 4: O Labirinto",
    focus: "Qualificação avançada não linear com CRM em tempo real",
    objective:
      "Executar conversa e registro estruturado em paralelo, validando autoridade, dor, timing e próximo passo.",
    briefing: {
      scenario:
        "Marina demonstra interesse, mas ainda não está claro quem decide, qual dor tem prioridade e quando a empresa pretende agir. A conversa e o CRM devem evoluir juntos.",
      example: {
        seller:
          "Além de você, quem participa da decisão e qual prazo vocês têm para reduzir o tempo de rampagem?",
        lead:
          "Eu influencio a escolha, mas a aprovação final é do diretor comercial; queremos resolver antes da próxima contratação, em 60 dias.",
      },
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
      title: "O Infiltrado",
      bias: "Persona influente e simpática que esconde falta de autoridade decisória.",
      failureTrap: "Aceita avançar sem decisor, budget ou timing claros.",
      successSignal: "SDR valida autoridade real e documenta riscos no CRM.",
    },
  },
  5: {
    id: 5,
    title: "Nível 5: O Fechamento",
    focus: "Urgência temporal e passagem de bastão para closer",
    objective:
      "Criar próximo passo claro, com critério de sucesso, agenda e contexto para closer.",
    briefing: {
      scenario:
        "Os critérios principais já foram discutidos. Agora você precisa confirmar valor, remover ambiguidades e combinar uma passagem de bastão útil para o closer.",
      example: {
        seller:
          "Se alinharmos com o diretor como reduzir a rampagem antes da próxima contratação, faz sentido agendarmos uma conversa com o closer na quinta-feira?",
        lead:
          "Sim. Inclua o diretor e envie antes um resumo com impacto esperado, prazo e responsáveis.",
      },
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
      title: "Prova de Fogo",
      bias: "Persona extrema aleatória com paciência passiva decrescente.",
      failureTrap: "Pressão de tempo induz fechamento sem alinhamento.",
      successSignal: "SDR confirma valor, risco, decisor, agenda e passagem completa.",
    },
  },
};

export const LEVEL_IDS = Object.keys(LEVELS).map(Number) as GameLevelId[];

export function getPhaseLabel(phase: GamePhase) {
  return {
    briefing: "Briefing",
    warmup: "Aquecimento",
    simulation: "Simulação",
    boss: "Boss fight",
  }[phase];
}

export function getLevel(levelId: GameLevelId): LevelDefinition {
  return LEVELS[levelId];
}

export function nextLevel(levelId: GameLevelId): GameLevelId {
  if (levelId >= 5) {
    return 5;
  }

  return (levelId + 1) as GameLevelId;
}
