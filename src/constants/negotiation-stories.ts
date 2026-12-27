import type { ObjectionTopic } from "@/constants/negotiation-ideas";

// What a registered condition is about. "other" has no written story, so the AI tells one around it.
export type ConditionKind = "warranty" | "exchange" | "support" | "instalments" | "discount" | "delivery" | "other";
export type NegotiationStory = { sign: string; reason: string };

// Which conditions answer the objection itself, and which ones answer something it can hide. A complaint about the delivery that hides the
// card limit makes no sense to whoever talks to the lead, so not every pair exists.
export const DIRECT_KINDS: Readonly<Record<ObjectionTopic, readonly ConditionKind[]>> = {
  price: ["instalments", "discount"], delivery: ["delivery"], trust: ["warranty", "exchange", "support"], opinion: [], general: [],
};
export const HIDDEN_KINDS: Readonly<Record<ObjectionTopic, readonly ConditionKind[]>> = {
  price: ["warranty", "exchange", "support", "delivery"], delivery: ["warranty", "exchange", "support"], trust: [],
  opinion: ["warranty", "exchange", "support", "instalments", "discount", "delivery"], general: ["warranty", "exchange", "support", "instalments", "discount", "delivery"],
};

// Written by hand: the free models told stories whose parts did not match. They fit a product or a service, never tell the gender of the
// lead and never ask for the condition. {data} is a date the registered delivery meets and the one in the offer misses.
export const NEGOTIATION_STORIES: Readonly<Record<Exclude<ConditionKind, "other">, readonly NegotiationStory[]>> = {
  warranty: [
    { sign: "Já passei raiva com isso antes.", reason: "O último que comprei deu problema em poucas semanas, e ninguém quis resolver." },
    { sign: "Da última vez não durou nada.", reason: "Paguei caro por um desses, parou de funcionar logo no começo e fiquei no prejuízo." },
    { sign: "Eu já perdi dinheiro assim.", reason: "O outro estragou rapidinho, e a loja disse que não era problema dela." },
    { sign: "Fiquei na mão uma vez e não esqueci.", reason: "O que eu tinha pifou logo nas primeiras semanas, e o conserto saiu do meu bolso." },
  ],
  exchange: [
    { sign: "Uma vez me arrependi feio.", reason: "Comprei um que não era nada do que eu esperava, e a loja não aceitou de volta." },
    { sign: "Tenho medo de escolher mal.", reason: "Da outra vez não serviu para o que eu precisava e ficou parado em casa, sem uso." },
    { sign: "Já comprei errado uma vez.", reason: "Não gostei do resultado, tentei desfazer a compra e perdi tudo o que tinha pago." },
  ],
  support: [
    { sign: "O que me pega é o depois.", reason: "Da última vez precisei de ajuda para usar, mandei mensagem e ninguém me respondeu." },
    { sign: "Já me deixaram falando com as paredes.", reason: "Tive uma dúvida logo na primeira semana e fiquei dias sem ninguém para me orientar." },
    { sign: "Sei como é depois que a gente paga.", reason: "A outra empresa sumiu assim que recebeu, e eu tive que me virar por conta própria." },
  ],
  instalments: [
    { sign: "Este mês está complicado para mim.", reason: "Tive um gasto grande em casa agora, e dividido em tão pouco pesa demais nas contas." },
    { sign: "É o jeito de pagar que me aperta.", reason: "Já tenho outras compras no cartão, e uma parcela alta dessas não cabe junto." },
    { sign: "Estou com as contas no limite.", reason: "Acabei de pagar o conserto do carro, e uma parcela desse tamanho me deixa no vermelho." },
  ],
  discount: [
    { sign: "Eu tinha me programado para isso.", reason: "Guardei um dinheiro para pagar tudo de uma vez, e faltou pouco para chegar nesse valor." },
    { sign: "Fiz as contas antes de falar com você.", reason: "Consigo pagar tudo agora, só que passou um pouquinho do que eu separei." },
  ],
  delivery: [
    { sign: "Tenho uma data em cima.", reason: "Tenho um compromisso marcado para {data} e preciso disso funcionando até lá." },
    { sign: "Estou sem nada para usar aqui.", reason: "O meu parou de vez ontem, e cada dia parado é um dia de trabalho que eu perco." },
    { sign: "Atraso já me custou caro.", reason: "Da última vez demorou tanto que eu perdi um compromisso que já estava marcado." },
  ],
};

// Why the lead spoke of the objection first: it ties the hidden reason to what was said before.
export const STORY_BRIDGES: Readonly<Record<ObjectionTopic, string>> = {
  price: "Não quero gastar de novo e passar por isso.",
  delivery: "Não posso esperar e ainda ficar na mão de novo.",
  trust: "", opinion: "Por isso eu vou com calma.", general: "Por isso fico com o pé atrás.",
};
