import type { AttemptNegotiation } from "@/types/simulation";

// The public part of a Level 3 attempt, as the browser receives it while the match runs.
export function buildAttemptNegotiation(overrides: Partial<AttemptNegotiation> = {}): AttemptNegotiation {
  return {
    offer: { product: "notebook para edição", price: 1500 },
    conditions: [
      { id: "c1", text: "Garantia de 2 anos com troca em 48 horas" },
      { id: "c2", text: "10 vezes sem juros" },
      { id: "c3", text: "Entrega em 3 dias úteis" },
    ],
    fictional: true,
    stages: [
      { id: "acknowledge", done: false },
      { id: "reason", done: false },
      { id: "answer", done: false },
    ],
    hint: "Entendo, é um valor que pesa mesmo.",
    notice: null,
    result: null,
    ...overrides,
  };
}

export const finishedNegotiation: NonNullable<AttemptNegotiation["result"]> = {
  objection: "Preço",
  literal: false,
  reason: "meu último notebook quebrou em um ano.",
  answer: "Garantia de 2 anos com troca em 48 horas",
  quotes: {
    acknowledge: "Entendo, é um valor que pesa mesmo.",
    reason: "Meu último quebrou em um ano.",
    answer: "A garantia é de 2 anos, com troca em 48 horas.",
  },
  mistakes: [],
};
