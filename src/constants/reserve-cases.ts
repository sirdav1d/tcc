import type { ObjectionTopic } from "@/constants/negotiation-ideas";
import type { DiSCProfile } from "@/types/domain";
import type { LeadCase, NegotiationCase, NegotiationOffer } from "@/types/pedagogy";

export const RESERVE_CASE_MODEL = "template";
// Only for a company that gave no average ticket.
export const RESERVE_OFFER_PRICE = 1_000;

// Written cases for when no AI answers: the conversation always opens. They fit any market and never tell the gender of the lead, which the case does not know.
// "{}" is where the company's own words go. It is always a sentence of its own, because they may be "Falta de tempo" or "Achei caro".
type Voices = Readonly<Record<DiSCProfile, string>>;
type ReserveNegotiation = Pick<NegotiationCase, "literal" | "sign" | "reason" | "conditions" | "answerId"> & {
  topic: ObjectionTopic;
  // What the seller sends first, after "Pagamento:" and "Entrega:". The lead complains about it, and every condition is better than it.
  terms: Required<Pick<NegotiationOffer, "payment" | "delivery">>; openings: Voices;
};

export const RESERVE_NEGOTIATION_SHARED: Pick<NegotiationCase, "routine"> = {
  routine: "Cuido de muita coisa ao mesmo tempo e deixo as compras para o fim do dia. Quando preciso escolher algo, pesquiso bastante antes.",
};

export const RESERVE_NEGOTIATION_CLOSINGS: Readonly<Record<DiSCProfile, NegotiationCase["closing"]>> = {
  D: { won: "Resolvido. Pode seguir.", lost: "Não vai dar. Se eu mudar de ideia, chamo." },
  I: { won: "Aí sim, era isso que faltava! Pode seguir com a proposta 😄", lost: "Acho que agora não vai rolar, mas valeu demais pela atenção! 😊" },
  S: { won: "Assim eu fico em paz com isso. Pode seguir com a proposta, por favor.", lost: "Agradeço a sua atenção. Vou pensar com calma e, qualquer coisa, eu chamo vocês." },
  C: { won: "Isso atende ao que eu precisava. Pode dar andamento à proposta.", lost: "Neste momento, não vou seguir com a proposta. Agradeço as informações." },
};

export const RESERVE_NEGOTIATIONS: readonly ReserveNegotiation[] = [
  {
    topic: "price",
    terms: { payment: "à vista no Pix ou em até 2 vezes no cartão", delivery: "em até 7 dias úteis" },
    openings: {
      D: "Caro. E só em 2 vezes.",
      I: "Nossa, adorei! Mas esse valor em 2 vezes me assustou 😅",
      S: "Gostei da proposta, só que esse valor em 2 vezes fica pesado para mim.",
      C: "O valor, dividido em até 2 vezes, está acima do que eu havia previsto.",
    },
    literal: true,
    sign: "O momento está complicado para mim.",
    reason: "Tive um gasto grande este mês e uma parcela alta não cabe nas minhas contas agora.",
    conditions: [
      { id: "c1", text: "Atendimento também aos sábados" },
      { id: "c2", text: "5% de desconto no Pix" },
      { id: "c3", text: "Parcelamento em até 10 vezes sem juros" },
      { id: "c4", text: "Entrega expressa em 3 dias úteis" },
    ],
    answerId: "c3",
  },
  {
    topic: "delivery",
    terms: { payment: "à vista no Pix ou em até 3 vezes no cartão", delivery: "em até 15 dias úteis" },
    openings: {
      D: "15 dias para entregar é muito.",
      I: "Amei! Só que 15 dias pra chegar é uma eternidade, hein 😬",
      S: "Gostei da proposta... só me preocupa um pouco esperar 15 dias pela entrega.",
      C: "O prazo de 15 dias úteis é maior do que eu havia planejado.",
    },
    literal: true,
    sign: "Tem uma coisa minha que depende disso.",
    reason: "Tenho um compromisso na semana que vem e conto com tudo pronto até lá.",
    conditions: [
      { id: "c1", text: "Entrega expressa em 3 dias úteis" },
      { id: "c2", text: "Parcelamento em até 10 vezes sem juros" },
      { id: "c3", text: "Aviso por WhatsApp em cada etapa do pedido" },
      { id: "c4", text: "Garantia de 1 ano, com conserto ou troca sem custo" },
    ],
    answerId: "c1",
  },
  {
    topic: "trust",
    terms: { payment: "à vista no Pix ou no cartão, antes da entrega", delivery: "em até 10 dias úteis" },
    openings: {
      D: "Pagar antes sem saber se é bom? Não.",
      I: "Adorei! Mas pagar antes sem saber se é bom me dá um medinho 😅",
      S: "Gostei da proposta, só me preocupa pagar antes de saber se é bom mesmo.",
      C: "A proposta pede o pagamento antes da entrega, e não posso avaliar a qualidade.",
    },
    literal: false,
    sign: "Já quebrei a cara antes.",
    reason: "Já paguei por uma coisa parecida que parou de funcionar em dois meses, e ninguém quis resolver.",
    conditions: [
      { id: "c1", text: "Pagamento só depois da entrega" },
      { id: "c2", text: "Garantia de 1 ano, com conserto ou troca sem custo" },
      { id: "c3", text: "Entrega expressa em 3 dias úteis" },
      { id: "c4", text: "Atendimento também aos sábados" },
    ],
    answerId: "c2",
  },
  {
    topic: "opinion",
    terms: { payment: "à vista no Pix ou em até 3 vezes no cartão", delivery: "em até 10 dias úteis" },
    openings: {
      D: "Por esse valor, não decido na hora.",
      I: "Gostei demais! Mas por esse valor preciso trocar uma ideia com o pessoal 😊",
      S: "Gostei, sim. Só que, por esse valor, queria conversar com mais alguém antes.",
      C: "É um valor que exige análise. Vou consultar outra pessoa antes de decidir.",
    },
    literal: false,
    sign: "Da outra vez eu me compliquei.",
    reason: "Da última vez resolvi sem ouvir ninguém, deu errado e me cobram até hoje.",
    conditions: [
      { id: "c1", text: "Parcelamento em até 10 vezes sem juros" },
      { id: "c2", text: "Entrega expressa em 3 dias úteis" },
      { id: "c3", text: "5% de desconto no Pix" },
      { id: "c4", text: "Devolução do valor em até 15 dias se você mudar de ideia" },
    ],
    answerId: "c4",
  },
  {
    topic: "general",
    terms: { payment: "à vista no Pix ou em até 3 vezes no cartão", delivery: "em até 10 dias úteis" },
    openings: {
      D: "{}. Com essa proposta, não fecho.",
      I: "{}! Curti a proposta, mas isso... 😅",
      S: "{}... gostei da proposta, mas isso pesa.",
      C: "{}. A proposta não considera esse ponto.",
    },
    literal: false,
    sign: "Já passei aperto com isso antes.",
    reason: "Já passei por isso com outra empresa e, quando precisei de ajuda, ninguém me respondeu.",
    conditions: [
      { id: "c1", text: "Parcelamento em até 10 vezes sem juros" },
      { id: "c2", text: "Atendimento com resposta no mesmo dia, mesmo depois da compra" },
      { id: "c3", text: "Entrega expressa em 3 dias úteis" },
      { id: "c4", text: "5% de desconto no Pix" },
    ],
    answerId: "c2",
  },
  {
    topic: "general",
    terms: { payment: "à vista no Pix ou em até 3 vezes no cartão", delivery: "em até 10 dias úteis" },
    openings: {
      D: "{}. A proposta não muda isso.",
      I: "{}! Proposta linda, mas isso pega 😬",
      S: "{}... a proposta me deixou em dúvida.",
      C: "{}. A proposta não responde a isso.",
    },
    literal: false,
    sign: "Já tive uma experiência ruim com isso.",
    reason: "Da última vez isso deu problema, eu desisti no meio e perdi o que já tinha pago.",
    conditions: [
      { id: "c1", text: "Devolução do valor em até 30 dias se você desistir" },
      { id: "c2", text: "Parcelamento em até 6 vezes no cartão" },
      { id: "c3", text: "Atendimento também aos sábados" },
      { id: "c4", text: "Entrega em até 5 dias úteis" },
    ],
    answerId: "c1",
  },
];

type ReserveLeadCase = Omit<LeadCase, "complaint" | "request" | "requestFits" | "closing" | "clues"> & {
  openings: Voices; complaint: string;
  // Two facts for each stage, in order: the first one is decisive.
  clues: Record<LeadCase["clues"][number]["stage"], ReadonlyArray<Pick<LeadCase["clues"][number], "fact" | "topic" | "question">>>;
};

export const RESERVE_LEAD_CLOSING: LeadCase["closing"] = {
  ready: "É isso que acontece comigo. Deu para entender o que eu preciso?",
  closed: "Vou ter que sair agora. Deu para entender o meu caso?",
};

export const RESERVE_LEAD_CASES: readonly ReserveLeadCase[] = [
  {
    openings: {
      D: "Procuro ajuda na área de {}. Vocês atendem?",
      I: "Oi, gente! Tô procurando ajuda na área de {}, vocês me salvam? 😊",
      S: "Oi, tudo bem? Estou procurando ajuda na área de {}. Vocês poderiam me atender?",
      C: "Olá. Procuro uma empresa da área de {} e gostaria de saber como funciona o atendimento.",
    },
    complaint: "{}. É isso que me incomoda hoje.",
    routine: "Minha semana é corrida e resolvo quase tudo pelo celular, entre um compromisso e outro.",
    clues: {
      today: [
        { fact: "Convivo com isso faz uns dois anos.", topic: "Há quanto tempo acontece", question: "Faz quanto tempo que isso acontece com você?" },
        { fact: "No começo era raro, agora é toda semana.", topic: "Com que frequência acontece", question: "Isso acontece sempre ou só de vez em quando?" },
      ],
      obstacle: [
        { fact: "Já tentei resolver por conta própria e o problema voltou.", topic: "O que já tentou", question: "O que você já tentou fazer para resolver?" },
        { fact: "Da última vez perdi um dia inteiro.", topic: "O que isso custou", question: "O que aconteceu da última vez?" },
      ],
      goal: [
        { fact: "Quero que pare de voltar, para eu não pensar mais nisso.", topic: "O que espera", question: "Como você gostaria que ficasse depois de resolvido?" },
        { fact: "Tenho um compromisso importante no mês que vem.", topic: "Se tem prazo", question: "Tem alguma data importante chegando?" },
      ],
    },
    need: "uma solução definitiva, feita por quem é da área, em vez de remendos por conta própria",
    reason: "O problema dura há dois anos e voltou depois da tentativa por conta própria, então um remendo não basta.",
  },
  {
    openings: {
      D: "Preciso de uma indicação na área de {}.",
      I: "Oiê! Preciso muito de uma dica na área de {}, me ajuda? 😄",
      S: "Olá! Eu queria uma orientação na área de {}, quando vocês puderem me responder.",
      C: "Olá. Preciso de uma recomendação na área de {}, de acordo com o meu caso.",
    },
    complaint: "{}. É disso que eu preciso cuidar.",
    routine: "Trabalho o dia todo e costumo ver essas coisas à noite, com calma.",
    clues: {
      today: [
        { fact: "Fui deixando para depois, já faz mais de um ano.", topic: "Como está hoje", question: "Como você tem lidado com isso até agora?" },
        { fact: "Só lembro quando me atrapalha.", topic: "Quando pesa", question: "Em que momento isso mais pesa?" },
      ],
      obstacle: [
        { fact: "Da outra vez escolhi o mais barato e não durou.", topic: "A última escolha", question: "Você já comprou algo para isso antes? Como foi?" },
        { fact: "Fiquei sem ninguém para tirar dúvida.", topic: "O apoio que teve", question: "Você teve com quem tirar dúvidas?" },
      ],
      goal: [
        { fact: "Quero acertar agora e não mexer nisso de novo tão cedo.", topic: "O que espera", question: "O que faria você sentir que acertou na escolha?" },
        { fact: "Queria deixar pronto antes das férias.", topic: "Se tem prazo", question: "Até quando você quer deixar isso pronto?" },
      ],
    },
    need: "uma opção feita para durar, escolhida com orientação, e não a mais barata",
    reason: "A escolha mais barata não durou e faltou orientação, então repetir o critério do preço traria o mesmo problema.",
  },
];
