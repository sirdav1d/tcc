import "server-only";
import type { WarmupLevel } from "@/types/warmup";

export const WARMUP_ANSWERS: Record<WarmupLevel, Record<string,{answer:string; explanation:string}>> = {
  1: {
    "n1-fit":{answer:"investigate",explanation:"O lead estar interessado não quer dizer que a empresa pode atendê-lo. Confirme o perfil dele primeiro e só depois prometa a proposta."},
    "n1-flag":{answer:"exclude",explanation:"Um pedido grande não cancela uma red flag. Pergunte se ela é verdadeira. Se for, explique ao lead por que a empresa não pode atendê-lo."},
    "n1-decision":{answer:"disqualify",explanation:"Explique com respeito que a red flag impede o atendimento. Se ela deixar de existir, vocês voltam a conversar."},
  },
  2: {
    "n2-request":{answer:"investigate",explanation:"O pedido diz o que o lead quer comprar, mas não diz para que ele vai usar. Pergunte isso antes de falar de modelo ou de oferecer outra coisa."},
    "n2-question":{answer:"usage",explanation:"Falta saber o que dá errado, e só uma pergunta aberta faz o lead contar. A pergunta que já traz a resposta ou que muda de assunto não descobre nada."},
    "n2-diagnosis":{answer:"grounded",explanation:"A resposta certa diz do que o lead precisa e usa duas coisas que ele contou. Sem essas falas, vira palpite. Na simulação, o diagnóstico que você escreve segue a mesma regra: o que o lead não contou não vale."},
  },
  3: {
    "n3-welcome":{answer:"acknowledge",explanation:"Primeiro mostre que entendeu a preocupação do lead. Depois, pergunte mais sobre ela. Discutir com o lead ou apressar a decisão faz ele se fechar."},
    "n3-reason":{answer:"open",explanation:"Uma pergunta aberta faz o lead contar o que está por trás da objeção. Desconto ou mais detalhes do produto respondem antes de você saber qual é o motivo."},
    "n3-answer":{answer:"solves",explanation:"Responda com a condição que resolve o motivo real que o lead contou. Outra condição, mesmo boa, não convence quem tem outra preocupação. Prometer algo que a empresa não oferece também não serve, porque o lead cobra depois."},
  },
  4: {
    "n4-profile":{answer:"disqualify",explanation:"Um problema urgente não muda o que a empresa atende. Decida pelos critérios antes de pensar na proposta, porque qualificar um lead que a empresa não atende encerra a partida."},
    "n4-problem":{answer:"investigate",explanation:"O que deu errado na outra compra costuma voltar como objeção depois da proposta. Se você perguntar agora, já vai saber o que preocupa o lead."},
    "n4-offer":{answer:"recall",explanation:"O lead tem medo de repetir a compra que deu defeito, e a garantia responde a esse medo. Dar desconto ou defender o preço não resolve isso. No desafio, oferecer desconto antes de descobrir o motivo real encerra a partida."},
  },
  5: {
    "n5-crm":{answer:"uncertain",explanation:"O closer confia no que está no CRM. Um número que o lead não disse atrapalha a venda, mesmo quando parece razoável. Pergunte ao lead e só depois preencha."},
    "n5-authority":{answer:"validate",explanation:"O cargo não garante que a pessoa possa aprovar a compra. Pergunte quem aprova e como a empresa toma essa decisão."},
    "n5-handoff":{answer:"complete",explanation:"Com a necessidade, a objeção e a condição combinada, o closer continua a venda sem repetir perguntas ao lead. O contato já está no CRM."},
  },
};
