import { NEGOTIATION_STORIES, type ConditionKind, type NegotiationStory } from "@/constants/negotiation-stories";
import type { IcpSegment } from "@/types/domain";
import type { LeadCase, LeadClue } from "@/types/pedagogy";

type ProblemFact = Pick<LeadClue, "fact" | "topic" | "question">;

// What the lead tells before the offer when no AI has written it, one fact for each stage. They fit any market and any registered pain, and
// never tell the gender of the lead. The problem is only what goes wrong, and the impact is what it costs: it hints at the story in
// NEGOTIATION_STORIES of the same kind, and never tells it. The AI writes the same idea with the routine of the lead.
type FactsByKind = Readonly<Record<Exclude<ConditionKind, "other">, readonly ProblemFact[]>>;
export const PROBLEM_FACTS: Readonly<{ today: readonly ProblemFact[]; obstacle: FactsByKind; impact: FactsByKind }> = {
  today: [
    { fact: "Hoje eu me viro com o que tenho, do jeito que dá.", topic: "Como faz hoje", question: "Como você faz isso hoje?" },
    { fact: "Preciso disso quase todo dia, de manhã até a noite.", topic: "Quanto usa", question: "Com que frequência você precisa disso?" },
    { fact: "Uso bastante, tanto no trabalho quanto fora dele.", topic: "Para que usa", question: "Para que você mais usa o que tem hoje?" },
  ],
  obstacle: {
    warranty: [
      { fact: "Vive dando defeito, sempre na hora em que eu mais preciso.", topic: "O que dá errado", question: "O que está dando errado hoje?" },
      { fact: "Funciona um pouco e logo para de novo.", topic: "O que acontece", question: "O que acontece quando dá problema?" },
      { fact: "Quando dá problema, para tudo de uma vez.", topic: "O que mudou", question: "O que te fez procurar a gente agora?" },
    ],
    exchange: [
      { fact: "Do jeito que está não atende, e eu vivo improvisando.", topic: "O que dá errado", question: "O que está dando errado hoje?" },
      { fact: "Nunca fica do jeito que eu preciso, por mais que eu ajeite.", topic: "O que acontece", question: "O que acontece quando dá problema?" },
      { fact: "Não encaixa no que eu faço, e eu tenho que adaptar toda vez.", topic: "O que mudou", question: "O que te fez procurar a gente agora?" },
    ],
    support: [
      { fact: "Quando dá errado, eu não sei nem por onde começar.", topic: "O que dá errado", question: "O que está dando errado hoje?" },
      { fact: "Eu me enrolo toda vez, e o que era simples vira uma novela.", topic: "O que acontece", question: "O que acontece quando dá problema?" },
      { fact: "Qualquer coisinha que sai do normal já para tudo.", topic: "O que mudou", question: "O que te fez procurar a gente agora?" },
    ],
    instalments: [
      { fact: "Dá problema toda semana, e nunca resolve de vez.", topic: "O que dá errado", question: "O que está dando errado hoje?" },
      { fact: "Eu arrumo de um lado, e logo dá problema do outro.", topic: "O que acontece", question: "O que acontece quando dá problema?" },
      { fact: "Continua igual, mesmo depois de consertar.", topic: "O que mudou", question: "O que te fez procurar a gente agora?" },
    ],
    discount: [
      { fact: "Faz meses que é assim, e só piora.", topic: "O que dá errado", question: "O que está dando errado hoje?" },
      { fact: "Dá problema quase toda semana, sempre do mesmo jeito.", topic: "O que acontece", question: "O que acontece quando dá problema?" },
      { fact: "Nunca funciona direito por muito tempo.", topic: "O que mudou", question: "O que te fez procurar a gente agora?" },
    ],
    delivery: [
      { fact: "Piorou muito de uns dias para cá.", topic: "O que dá errado", question: "O que está dando errado hoje?" },
      { fact: "Agora para toda hora, no meio do que eu estou fazendo.", topic: "O que acontece", question: "O que acontece quando dá problema?" },
      { fact: "Está cada dia mais complicado, e já não dá para confiar.", topic: "O que mudou", question: "O que te fez procurar a gente agora?" },
    ],
  },
  impact: {
    warranty: [
      { fact: "Eu paro tudo e fico sem ter como continuar.", topic: "O que isso prejudica", question: "Isso tem atrapalhado muito a sua rotina?" },
      { fact: "Cada vez que isso acontece eu perco umas boas horas.", topic: "O que isso custa", question: "Você chega a perder tempo quando isso acontece?" },
      { fact: "Já me deixou na mão bem no meio de uma coisa importante.", topic: "A última vez", question: "Isso já te deixou na mão em alguma hora importante?" },
    ],
    exchange: [
      { fact: "Perco tempo todo dia tentando adaptar o que não serve.", topic: "O que isso prejudica", question: "Isso tem atrapalhado muito a sua rotina?" },
      { fact: "Acabo fazendo tudo duas vezes, porque nunca sai como eu preciso.", topic: "O que isso custa", question: "Você chega a perder tempo quando isso acontece?" },
      { fact: "Já deixei de fazer coisa que eu queria, porque não dava com o que eu tenho.", topic: "A última vez", question: "Isso já te deixou na mão em alguma hora importante?" },
    ],
    support: [
      { fact: "Perco a tarde inteira tentando entender o que houve.", topic: "O que isso prejudica", question: "Isso tem atrapalhado muito a sua rotina?" },
      { fact: "Fico sem fazer nada até achar alguém que saiba mexer.", topic: "O que isso custa", question: "Você chega a perder tempo quando isso acontece?" },
      { fact: "Já desisti no meio, porque não sabia como resolver.", topic: "A última vez", question: "Isso já te deixou na mão em alguma hora importante?" },
    ],
    instalments: [
      { fact: "Já gastei com conserto mais de uma vez, e voltou tudo.", topic: "O que isso prejudica", question: "Isso tem atrapalhado muito a sua rotina?" },
      { fact: "Cada vez é mais um gasto, e eu já nem conto mais.", topic: "O que isso custa", question: "Você chega a perder tempo quando isso acontece?" },
      { fact: "Vivo gastando um pouco aqui e ali com isso.", topic: "A última vez", question: "Isso já te deixou na mão em alguma hora importante?" },
    ],
    discount: [
      { fact: "Está me atrapalhando tanto que eu comecei a juntar dinheiro para resolver.", topic: "O que isso prejudica", question: "Isso tem atrapalhado muito a sua rotina?" },
      { fact: "Perco um tempão toda semana, então eu separei uma quantia só para isso.", topic: "O que isso custa", question: "Você chega a perder tempo quando isso acontece?" },
      { fact: "Já deixei de fazer outras coisas para guardar dinheiro para isso.", topic: "A última vez", question: "Isso já te deixou na mão em alguma hora importante?" },
    ],
    delivery: [
      { fact: "Está me atrasando em tudo, e o serviço vai acumulando.", topic: "O que isso prejudica", question: "Isso tem atrapalhado muito a sua rotina?" },
      { fact: "Ontem mesmo parei no meio, com um monte de coisa para terminar.", topic: "O que isso custa", question: "Você chega a perder tempo quando isso acontece?" },
      { fact: "Perco um bom pedaço do dia, justo agora que eu não posso parar.", topic: "A última vez", question: "Isso já te deixou na mão em alguma hora importante?" },
    ],
  },
};

// What the impact written by the AI also lets slip, by the kind of the condition that answers the objection later. Without the money the
// objection comes out of nowhere, so those two are checked.
export const PROBLEM_HINTS: Readonly<Record<Exclude<ConditionKind, "other">, { idea: string; said?: RegExp }>> = {
  warranty: { idea: "quando isso para de funcionar, você fica sem ter o que usar" },
  exchange: { idea: "o que você tem hoje não serve direito para o que você precisa" },
  support: { idea: "quando dá errado, você não sabe como resolver" },
  instalments: { idea: "você já gastou dinheiro com isso, sem dizer quanto", said: /\b(?:gast|pag(?:uei|amos|ar|o\b)|dinheiro|grana|consert|custou|bolso)/ },
  discount: { idea: "você já vem juntando dinheiro para resolver isso, sem dizer quanto", said: /\b(?:junt|guard|separ|econom|dinheiro|grana)/ },
  delivery: { idea: "isso está atrasando você agora, sem dizer data nenhuma" },
};

// Nobody speaks when the three stages are told: the button that sends the offer takes over.
export const SALE_PROBLEM_CLOSING: LeadCase["closing"] = { ready: "", closed: "Preciso sair agora. Outro dia a gente continua essa conversa." };

// For a company that registered fewer than three conditions, or none that can answer the objection.
export const FICTIONAL_CONDITIONS: readonly string[] = ["Garantia de 1 ano", "Parcelamento em até 10x sem juros", "Entrega em até 3 dias úteis"];

// The delivery story that is true whatever the date of the lead. The others are about a date the offer would miss.
export const PAST_DELAY_STORY = NEGOTIATION_STORIES.delivery[2];

// The one whose {data} is, in a sale, the date the lead has already told.
export const DATED_STORY = NEGOTIATION_STORIES.delivery[0];
// In a sale the lead has already told a problem that still goes on, so it cannot say that everything stopped for good yesterday.
export const ONGOING_PROBLEM_STORY: NegotiationStory = { sign: "Estou contando os dias.", reason: "Do jeito que está não dá para continuar: cada dia a mais é mais tempo que eu perco." };
// In a sale the lead has already said that a company is buying, so the money and the thing that failed are not from home.
export const COMPANY_STORIES: ReadonlyMap<string, NegotiationStory> = new Map([
  [NEGOTIATION_STORIES.warranty[3].sign, { sign: "A gente ficou na mão uma vez.", reason: "O que a gente tinha pifou logo nas primeiras semanas, e o conserto saiu do nosso bolso." }],
  [NEGOTIATION_STORIES.exchange[1].sign, { sign: "Tenho medo de escolher mal.", reason: "Da outra vez não serviu para o que a gente precisava e ficou parado em um canto, sem uso." }],
  [NEGOTIATION_STORIES.instalments[0].sign, { sign: "Este mês está apertado por aqui.", reason: "A empresa teve um gasto grande agora, e dividido em tão pouco pesa demais no caixa." }],
  [NEGOTIATION_STORIES.instalments[1].sign, { sign: "É o jeito de pagar que aperta.", reason: "O cartão da empresa já tem outras compras, e uma parcela alta dessas não cabe junto." }],
  [NEGOTIATION_STORIES.instalments[2].sign, { sign: "As contas daqui estão no limite.", reason: "A empresa acabou de pagar um conserto caro, e uma parcela desse tamanho deixa o caixa no vermelho." }],
  [NEGOTIATION_STORIES.discount[0].sign, { sign: "Eu tinha me programado para isso.", reason: "Separei a verba para pagar tudo de uma vez, e faltou pouco para chegar nesse valor." }],
]);

// Each one completes "quem decide é ...". A lead who has to ask somebody else never decides alone.
export const DECIDES_ALONE = "só quem está comprando";
export const SHARED_DECIDERS: Readonly<Record<IcpSegment, readonly string[]>> = {
  B2B: ["a diretoria da empresa", "um sócio, junto com quem está comprando", "a chefia da área"],
  B2C: ["a família, em conjunto", "quem está comprando, junto com um irmão"],
};

// Price of the offer over the budget of the lead. A discount closes only a small gap, so there the lead almost had the money.
export const PRICE_OVER_BUDGET = { objection: [1.05, 1.15], discount: [1.05, 1.08], fits: [0.8, 0.95] } as const;
// Date of the lead over the days of the offer. The offer counts business days, and seven of them take ten days.
export const DEADLINE_OVER_DELIVERY = { late: [0.7, 0.9], onTime: [1.4, 3] } as const;
// Days taken for an offer that says nothing about the delivery.
export const USUAL_DELIVERY_DAYS = 10;
// Up to this many days in the offer, a lead who needs it sooner has a date in the next days.
export const NEAR_DELIVERY_DAYS = 10;
