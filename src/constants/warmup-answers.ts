import "server-only";
import type { WarmupLevel } from "@/types/warmup";

export const WARMUP_ANSWERS: Record<WarmupLevel, Record<string,{answer:string; explanation:string}>> = {
  1: {
    "n1-fit":{answer:"investigate",explanation:"O lead estar interessado não quer dizer que a empresa pode atendê-lo. Confirme o perfil dele primeiro e só depois prometa a proposta."},
    "n1-flag":{answer:"exclude",explanation:"Um pedido grande não cancela uma red flag. Pergunte se ela é verdadeira. Se for, explique ao lead por que a empresa não pode atendê-lo."},
    "n1-decision":{answer:"disqualify",explanation:"Explique com respeito que a red flag impede o atendimento. Se ela deixar de existir, vocês voltam a conversar."},
  },
  2: {
    "n2-request":{answer:"investigate",explanation:"Um pedido diz o que o lead quer, mas não diz do que ele precisa. Pergunte como ele usa hoje antes de aceitar o pedido ou oferecer algo."},
    "n2-question":{answer:"usage",explanation:"Uma pergunta aberta sobre o uso faz o lead contar a rotina dele. Pergunta que só confirma o pedido ou muda de assunto não traz fatos novos."},
    "n2-diagnosis":{answer:"grounded",explanation:"Um diagnóstico se sustenta quando a conclusão combina com o que o lead contou e cita pelo menos duas falas dele. Afirmar algo que ele não disse não serve."},
  },
  3: {
    "n3-welcome":{answer:"acknowledge",explanation:"Primeiro mostre que entendeu a preocupação do lead. Depois, pergunte mais sobre ela. Discutir com o lead ou apressar a decisão faz ele se fechar."},
    "n3-reason":{answer:"open",explanation:"Uma pergunta aberta faz o lead contar o que está por trás da objeção. Desconto ou mais detalhes do produto respondem antes de você saber qual é o motivo."},
    "n3-answer":{answer:"solves",explanation:"Responda com a condição que resolve o motivo real que o lead contou. Outra condição, mesmo boa, não convence quem tem outra preocupação. Prometer algo que a empresa não oferece também não serve, porque o lead cobra depois."},
  },
  4: {
    "n4-priority":{answer:"uncertain",explanation:"Anote o que o lead confirmou e o que ainda falta perguntar. Assim, quem ler o CRM sabe em que ponto a conversa parou."},
    "n4-authority":{answer:"validate",explanation:"O cargo não garante que a pessoa possa aprovar a compra. Pergunte quem aprova e como a empresa toma essa decisão."},
    "n4-bant":{answer:"all",explanation:"BANT são quatro pontos: orçamento, autoridade, necessidade e prazo. Se faltar confirmar um deles, o lead ainda não está qualificado."},
  },
  5: {
    "n5-signal":{answer:"specific",explanation:"O lead que pergunta quanto tempo leva para usar a solução já se imagina com ela. Aproveite para confirmar o que ele ganha com a solução e quem decide a compra."},
    "n5-handoff":{answer:"complete",explanation:"O closer precisa dos dados da empresa, do BANT, dos riscos e da data da reunião. Assim, ele continua a conversa sem repetir perguntas ao lead."},
    "n5-urgency":{answer:"legitimate",explanation:"A urgência honesta vem do próprio lead: o prazo que ele tem para resolver o problema e o que ele perde se adiar a compra."},
  },
};
