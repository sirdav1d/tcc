import type { GameLevelId, LevelDefinition } from "@/types/domain";

export const LEVELS: Record<GameLevelId, LevelDefinition> = {
  0: {
    id: 0,
    title: "Nível 0: Fundamentos",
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
    crmRequired: false,
    hasBossFight: false,
  },
  1: {
    id: 1,
    title: "Nível 1: A Qualificação",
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
    purpose:
      "Lead que chega com um pedido nem sempre sabe do que precisa. Aqui você conversa com ele, entende o contexto, o problema e o impacto na rotina dele, e escreve um diagnóstico apoiado no que ouviu.",
    objective:
      "Conduzir uma conversa aberta até entender do que o lead precisa e escrever por quê, com base no que ele contou.",
    briefing: {
      expectedBehavior:
        "Entenda como é o dia a dia do lead, o que dá errado e o que isso prejudica na rotina dele. Depois escreva do que ele precisa e cite duas coisas que ele contou.",
      steps: [
        { title: "Contexto", description: "Pergunte para que o lead usa o que tem hoje." },
        { title: "Problema", description: "Pergunte o que dá errado e quando isso acontece." },
        { title: "Impacto", description: "Descubra o que o problema prejudica na rotina do lead." },
        { title: "Diagnóstico", description: "Escreva do que o lead precisa e cite duas coisas que ele contou." },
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
    purpose:
      "Aqui você junta os três primeiros níveis em uma conversa só, com o mesmo lead: confere o perfil, entende o problema e responde à objeção.",
    objective:
      "Decidir se a empresa atende o lead, entender o problema dele e responder à objeção com uma condição da empresa.",
    briefing: {
      expectedBehavior:
        "Confirme todos os critérios antes de qualificar o lead, entenda o problema dele e use o que ele contou para responder à objeção.",
      steps: [
        { title: "Perfil", description: "Pergunte sobre todos os critérios e decida se a empresa atende o lead." },
        { title: "Problema", description: "Descubra o contexto, o problema e o impacto na rotina do lead." },
        { title: "Proposta", description: "Envie a proposta e responda à objeção com uma condição da empresa." },
      ],
      concepts: [
        { term: "O que muda", definition: "O que o lead conta sobre o problema ajuda você a responder à objeção no final." },
        { term: "Botões da conversa", definition: "Os botões de qualificar o lead e de enviar a proposta aparecem quando cada momento termina." },
        { term: "Vitória e derrota", definition: "Você vence ao convencer o lead ou ao desqualificar quem a empresa não atende, e perde se errar essa decisão ou ficar sem mensagens." },
      ],
    },
    warmup: [
      "Confirme todos os critérios antes de qualificar o lead.",
      "Descubra o contexto, o problema e o impacto na rotina do lead.",
      "Use o que o lead contou sobre o problema para responder à objeção.",
    ],
    crmRequired: false,
    hasBossFight: true,
    boss: {
      title: "Desafio da Oportunidade",
      bias: "Lead que a empresa atende, com um problema real e uma objeção que pode esconder outra preocupação.",
      failureTrap: "Oferece desconto antes de descobrir o motivo real, ou responde à objeção sem usar o que o lead contou.",
      successSignal: "Vendedor qualifica o lead, entende o problema dele e responde ao motivo real com uma condição da empresa.",
    },
  },
  5: {
    id: 5,
    title: "Nível 5: O Fechamento",
    purpose:
      "Aqui você faz a conversa do Nível 4 sem ajuda e passa o caso ao closer: preenche o CRM, escreve o relatório e marca a reunião.",
    objective:
      "Convencer o lead, anotar no CRM o que ele contou, escrever o relatório para o closer e marcar a reunião.",
    briefing: {
      expectedBehavior:
        "Anote no CRM só o que o lead contou, escreva no relatório o que vocês combinaram e marque a reunião em um horário em que o lead pode.",
      steps: [
        { title: "Venda", description: "Convença o lead como no Nível 4, agora sem sugestões do painel, e preencha o CRM durante a conversa." },
        { title: "Relatório", description: "Escreva para o closer do que o lead precisa, por que quase não comprou e o que vocês combinaram." },
        { title: "Reunião", description: "Escolha um horário do closer em que o lead pode." },
      ],
      concepts: [
        { term: "Closer", definition: "O vendedor que assume depois da reunião marcada e fecha a venda." },
        { term: "Aba Dicas", definition: "Mostra os critérios da empresa e, depois da proposta, as condições que você pode oferecer." },
        { term: "Vitória e derrota", definition: "Você vence ao marcar a reunião, e perde pelos mesmos motivos do Nível 4 ou se o último relatório for recusado." },
      ],
    },
    warmup: [
      "Deixe em branco no CRM o que o lead ainda não contou e pergunte antes de passar o caso.",
      "Descubra quem aprova a compra, mesmo quando o cargo do lead é alto.",
      "Conte ao closer do que o lead precisa, por que hesitou e o que foi combinado.",
    ],
    crmRequired: true,
    hasBossFight: true,
    boss: {
      title: "Desafio de Fechamento",
      bias: "Lead que a empresa atende e que só conta o que o vendedor pergunta.",
      failureTrap: "Passa ao closer dados que o lead não contou ou uma condição que não foi combinada.",
      successSignal: "Vendedor convence o lead, preenche o CRM com o que ele contou, tem o relatório aprovado e marca a reunião.",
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
  4: "No Nível 4, você vai conferir o perfil, entender o problema e responder à objeção do mesmo lead, em uma conversa só.",
  5: "No Nível 5, você vai fazer a venda inteira sem ajuda, preencher o CRM, escrever o relatório e marcar a reunião com o closer.",
};
