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
    focus: "Confirmar se o lead tem o perfil de cliente ideal (ICP) e perceber os sinais de alerta (red flags).",
    purpose:
      "Nem todo interessado é um bom cliente. Aqui você aprende a descobrir isso logo no começo da conversa, antes de falar em proposta.",
    objective:
      "Descobrir se o lead é um cliente que a empresa atende e decidir: qualificar ou desqualificar.",
    briefing: {
      expectedBehavior:
        "Pergunte sobre todos os critérios. Se o lead atender a todos, qualifique o lead. Se algo impedir o atendimento, desqualifique o lead.",
      steps: [
        { title: "Pergunte", description: "Faça uma pergunta para cada critério." },
        { title: "Compare", description: "Veja se a resposta combina com o que a empresa atende." },
        { title: "Decida", description: "Se o lead atende a todos os critérios, qualifique o lead. Se algo impede o atendimento, desqualifique." },
      ],
      concepts: [
        { term: "ICP (Perfil de Cliente Ideal)", definition: "O tipo de cliente que a empresa quer atender. É descrito por critérios, como PJ ou PF e tamanho da equipe." },
        { term: "B2B e B2C", definition: "B2B é vender para outras empresas. B2C é vender para pessoas, para uso próprio." },
        { term: "Red flag", definition: "Um sinal de alerta: algo que impede a empresa de atender o lead, como um orçamento abaixo do mínimo." },
      ],
    },
    warmup: [
      "Confirme os critérios do ICP antes de prometer o próximo passo.",
      "Investigue se uma condição de desqualificação se aplica ao lead.",
      "Compare todas as respostas do lead com os critérios antes de qualificar ou desqualificar.",
    ],
    evaluatedSkills: ["triagem"],
    crmRequired: false,
    hasBossFight: true,
    boss: {
      title: "Desafio de Qualificação",
      bias: "Lead em cargo sênior que aparenta ser uma oportunidade valiosa.",
      failureTrap: "Oculta uma red flag inegociável e incentiva o SDR a ignorar critério.",
      successSignal: "SDR confirma critérios objetivos antes de qualificar.",
    },
  },
  2: {
    id: 2,
    title: "Nível 2: O Diagnóstico",
    focus: "Descobrir do que o lead precisa e explicar por quê",
    purpose:
      "Lead que chega com um pedido nem sempre sabe do que precisa. Aqui você conversa com ele, entende como é hoje, o que atrapalha e o que ele quer, e escreve um diagnóstico apoiado no que ouviu.",
    objective:
      "Conduzir uma conversa aberta até entender do que o lead precisa e escrever por quê, com base no que ele contou.",
    briefing: {
      expectedBehavior:
        "Entenda como o lead usa o que tem hoje, o que atrapalha e o que ele quer. Depois escreva do que ele precisa e cite duas coisas que ele contou.",
      steps: [
        { title: "Como é hoje", description: "Pergunte como o lead usa o que tem hoje." },
        { title: "O que atrapalha", description: "Pergunte quando o problema aparece e o que ele já tentou." },
        { title: "O objetivo", description: "Pergunte o que o lead espera resolver." },
      ],
      concepts: [
        { term: "Diagnóstico", definition: "A conclusão do que o lead precisa, com o porquê." },
        { term: "Apoio", definition: "Uma fala do lead que comprova a conclusão, citada com as palavras dele." },
        { term: "Fato inventado", definition: "Uma informação sobre o lead que ele não contou. Um diagnóstico com fato inventado não é aprovado." },
      ],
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
      bias: "Lead que pede o que acha que precisa e não conta mais nada por conta própria.",
      failureTrap: "Aceita o pedido ou oferece a solução antes de descobrir do que o lead precisa.",
      successSignal: "SDR descobre do que o lead precisa e escreve um diagnóstico apoiado em duas falas dele.",
    },
  },
  3: {
    id: 3,
    title: "Nível 3: A Negociação",
    focus: "Acolher a objeção, descobrir o motivo real e responder com uma condição da empresa",
    purpose:
      "Toda venda tem objeções. Aqui você acolhe a preocupação do lead, descobre o motivo real por trás dela e responde com uma condição que a empresa oferece.",
    objective:
      "Tratar a objeção do lead: acolher a preocupação, descobrir o motivo real e responder com a condição que o resolve.",
    briefing: {
      expectedBehavior:
        "Reconheça a preocupação do lead sem discutir. Descubra o motivo real por trás da objeção. Depois responda com a condição da empresa que resolve esse motivo.",
      steps: [
        { title: "Acolha", description: "Mostre que você entendeu a preocupação do lead, sem discutir." },
        { title: "Investigue", description: "Pergunte o que está por trás da objeção." },
        { title: "Responda", description: "Responda com a condição da empresa que resolve o motivo real, sem oferecer desconto logo de cara." },
      ],
      concepts: [
        { term: "Objeção", definition: "O motivo que o lead dá para não avançar, como preço, prazo ou risco." },
        { term: "Acolher", definition: "Reconhecer a preocupação do lead antes de responder." },
        { term: "Motivo real", definition: "O que está por trás da objeção. “Está caro” pode ser dúvida sobre o resultado." },
      ],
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
      bias: "Lead que levanta uma objeção e esconde o motivo real por trás dela.",
      failureTrap: "Oferece desconto antes de descobrir o motivo real, ou discute a preocupação do lead.",
      successSignal: "Vendedor acolhe a preocupação, descobre o motivo real e responde com uma condição da empresa.",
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
      steps: [
        { title: "Investigue", description: "Pergunte sobre verba, quem decide, necessidade e prazo." },
        { title: "Confira", description: "Pergunte quem aprova a compra, mesmo que o cargo seja alto." },
        { title: "Registre", description: "Anote no CRM só o que o lead confirmou." },
      ],
      concepts: [
        { term: "BANT", definition: "Quatro pontos para confirmar: orçamento, autoridade, necessidade e prazo." },
        { term: "Autoridade", definition: "Quem aprova a compra. Nem sempre é a pessoa com quem você conversa." },
        { term: "CRM", definition: "Onde ficam registrados os fatos confirmados e o que ainda falta saber." },
      ],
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
      steps: [
        { title: "Confirme", description: "Veja o que o lead ganha com a compra e por que comprar agora." },
        { title: "Agende", description: "Combine a data e o horário da reunião com quem decide." },
        { title: "Repasse", description: "Registre para o closer o que foi combinado com o lead, os riscos e o próximo passo." },
      ],
      concepts: [
        { term: "Closer", definition: "O vendedor que assume depois da reunião marcada e fecha a venda." },
        { term: "Handoff", definition: "A passagem do caso para o closer, com tudo o que você descobriu." },
        { term: "Urgência real", definition: "Um motivo do próprio lead para comprar agora, como um prazo da empresa." },
      ],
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

// Shown when the previous level ends, in plain words: the player has not met the terms of the next level yet.
export const NEXT_LEVEL_GOALS: Partial<Record<GameLevelId, string>> = {
  2: "No Nível 2, você vai conversar com o lead para descobrir do que ele precisa e escrever por quê.",
  3: "No Nível 3, você vai responder às objeções do lead depois de descobrir o motivo real de cada uma.",
  4: "No Nível 4, você vai descobrir quem decide a compra e registrar no CRM o que o lead confirmar.",
  5: "No Nível 5, você vai marcar a reunião com o lead e entregar o caso pronto ao closer.",
};
