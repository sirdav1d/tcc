import type { NegotiationCase } from "@/types/pedagogy";

export const negotiation: NegotiationCase = {
  offer: { product: "notebook para edição", price: 1500 },
  conditions: [
    { id: "c1", text: "Garantia de 2 anos com troca em 48 horas" },
    { id: "c2", text: "10 vezes sem juros" },
    { id: "c3", text: "Entrega em 3 dias úteis" },
    { id: "c4", text: "5% de desconto no Pix" },
  ],
  fictional: true,
  objection: "Preço",
  routine: "Edito vídeos de casamento quase todo fim de semana e entrego na terça.",
  sign: "Já me dei mal comprando computador antes.",
  reason: "Meu último notebook quebrou em um ano e tenho medo de gastar de novo.",
  literal: false,
  answerId: "c1",
  hints: { acknowledge: "Entendo, é um valor que pesa mesmo.", reason: "O que te deixou com o pé atrás?" },
  closing: { won: "Assim eu fico mais tranquila. Pode seguir.", lost: "Vou pensar com calma e qualquer coisa te chamo." },
};

export const negotiationOpening = "Achei caro.";
