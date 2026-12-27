import { describe, expect, it } from "vitest";
import { attemptNegotiationSchema, attemptViewSchema } from "@/lib/validation/simulation";
import { buildAttempt } from "./support/attempt";
import { negotiation } from "./support/negotiation";

const activeView = {
  offer: negotiation.offer,
  conditions: negotiation.conditions,
  fictional: negotiation.fictional,
  stages: [
    { id: "acknowledge" as const, done: false },
    { id: "reason" as const, done: false },
    { id: "answer" as const, done: false },
  ],
  hint: negotiation.hints.acknowledge,
  notice: null,
  result: null,
};

const finishedView = {
  ...activeView,
  stages: activeView.stages.map((stage) => ({ ...stage, done: true })),
  hint: null,
  result: {
    objection: negotiation.objection,
    literal: negotiation.literal,
    reason: negotiation.reason,
    answer: negotiation.conditions[0].text,
    quotes: { acknowledge: "Entendo", reason: negotiation.reason, answer: negotiation.conditions[0].text },
    mistakes: [],
  },
};

describe("visão da negociação", () => {
  it("aceita a visão de uma partida ativa e a de uma encerrada", () => {
    expect(attemptNegotiationSchema.safeParse(activeView).success).toBe(true);
    expect(attemptNegotiationSchema.safeParse(finishedView).success).toBe(true);
  });

  it("aceita a proposta com e sem os termos de pagamento e entrega", () => {
    const offer = { ...negotiation.offer, payment: "em até 3 vezes no cartão", delivery: "em até 15 dias úteis" };
    expect(attemptNegotiationSchema.parse({ ...activeView, offer }).offer).toEqual(offer);
    expect(attemptNegotiationSchema.safeParse({ ...activeView, offer: { ...offer, reason: "segredo" } }).success).toBe(false);
  });

  it.each(["sign", "reason", "answerId", "literal", "hints"])("recusa %s fora do resultado", (field) =>
    expect(attemptNegotiationSchema.safeParse({ ...activeView, [field]: "x" }).success).toBe(false));

  it("aceita a negociação na visão da tentativa", () => {
    expect(attemptViewSchema.safeParse(buildAttempt({ levelId: 3, negotiation: finishedView })).success).toBe(true);
  });
});
