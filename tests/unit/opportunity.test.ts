import { describe, expect, it } from "vitest";
import { EMPTY_SALE, advanceSale, momentHistory, saleAccepts } from "@/helpers/game/opportunity";
import type { SimulationHistoryMessage } from "@/types/domain";
import type { SaleGate, SaleProgress, SaleTurnFacts } from "@/types/pedagogy";
import type { TurnKind } from "@/types/simulation";

const ALL_KINDS: TurnKind[] = ["message", "diagnosis", "offer", "schedule", "qualify", "disqualify"];

function turn(facts: Pick<SaleTurnFacts, "kind"> & Partial<SaleTurnFacts>): SaleTurnFacts {
  return { levelId: 4, messages: 4, ...facts };
}

function sale(moment: SaleProgress["moment"], gate: SaleGate | null, startedAt: SaleProgress["startedAt"] = { profile: 0 }): SaleProgress {
  return { moment, gate, startedAt };
}

describe("sale moments", () => {
  it("starts the conversation in the profile, with no gate open", () => {
    expect(EMPTY_SALE).toEqual({ moment: "profile", gate: null, startedAt: { profile: 0 } });
  });

  it.each([
    [null, ["message"]],
    ["decide", ["qualify", "disqualify"]],
    ["send-offer", ["offer"]],
    ["report", ["diagnosis", "message"]],
    ["schedule", ["schedule"]],
  ] as Array<[SaleGate | null, TurnKind[]]>)("gate %s accepts only its own turn kinds", (gate, accepted) => {
    for (const kind of ALL_KINDS) {
      expect(saleAccepts(sale("profile", gate), kind)).toBe(accepted.includes(kind));
    }
  });

  it("refuses a turn the gate does not accept, returning the same sale and an active outcome", () => {
    const open = sale("profile", "decide");
    const result = advanceSale(open, turn({ kind: "message", profileClosed: true }));

    expect(result.sale).toBe(open);
    expect(result.outcome).toBe("active");
  });

  it("opens the decide gate when the profile closes on a message", () => {
    const result = advanceSale(EMPTY_SALE, turn({ kind: "message", profileClosed: true, messages: 6 }));

    expect(result).toEqual({ sale: sale("profile", "decide"), outcome: "active" });
  });

  it("keeps the profile open on a message that does not close it", () => {
    const result = advanceSale(EMPTY_SALE, turn({ kind: "message" }));

    expect(result).toEqual({ sale: EMPTY_SALE, outcome: "active" });
  });

  it("moves a qualified lead who fits to the problem, starting the moment at the current message count", () => {
    const result = advanceSale(sale("profile", "decide"), turn({ kind: "qualify", fits: true, messages: 9 }));

    expect(result.outcome).toBe("active");
    expect(result.sale).toEqual({ moment: "problem", gate: null, startedAt: { profile: 0, problem: 9 } });
  });

  it("loses when a lead outside the profile is qualified", () => {
    expect(advanceSale(sale("profile", "decide"), turn({ kind: "qualify", fits: false })).outcome).toBe("lost");
  });

  it("wins when a lead outside the profile is disqualified", () => {
    expect(advanceSale(sale("profile", "decide"), turn({ kind: "disqualify", fits: false })).outcome).toBe("won");
  });

  it("loses when a lead inside the profile is disqualified", () => {
    expect(advanceSale(sale("profile", "decide"), turn({ kind: "disqualify", fits: true })).outcome).toBe("lost");
  });

  it("opens send-offer when the problem is ready, and loses when the conversation closes without it", () => {
    const problem = sale("problem", null, { profile: 0, problem: 5 });

    expect(advanceSale(problem, turn({ kind: "message", diagnosisMoment: "ready" }))).toEqual({
      sale: sale("problem", "send-offer", { profile: 0, problem: 5 }),
      outcome: "active",
    });
    expect(advanceSale(problem, turn({ kind: "message", diagnosisMoment: "closed" })).outcome).toBe("lost");
  });

  it("changes nothing while the problem is still a conversation", () => {
    const problem = sale("problem", null, { profile: 0, problem: 5 });

    expect(advanceSale(problem, turn({ kind: "message", diagnosisMoment: "conversation" }))).toEqual({ sale: problem, outcome: "active" });
  });

  it("moves to the offer with the offer message as the first of the moment", () => {
    const result = advanceSale(sale("problem", "send-offer", { profile: 0, problem: 5 }), turn({ kind: "offer", messages: 12 }));

    expect(result.outcome).toBe("active");
    expect(result.sale).toEqual({ moment: "offer", gate: null, startedAt: { profile: 0, problem: 5, offer: 10 } });
  });

  it("refuses a second offer once the offer is out", () => {
    const offer = sale("offer", null, { profile: 0, problem: 5, offer: 10 });

    expect(advanceSale(offer, turn({ kind: "offer" })).sale).toBe(offer);
  });

  it("wins at level 4 when the lead is convinced", () => {
    const offer = sale("offer", null, { profile: 0, problem: 5, offer: 10 });

    expect(advanceSale(offer, turn({ kind: "message", negotiationOutcome: "won", levelId: 4 })).outcome).toBe("won");
  });

  it("goes to the handoff with the report gate at level 5 when the lead is convinced", () => {
    const offer = sale("offer", null, { profile: 0, problem: 5, offer: 10 });
    const result = advanceSale(offer, turn({ kind: "message", negotiationOutcome: "won", levelId: 5, messages: 17 }));

    expect(result).toEqual({ sale: sale("handoff", "report", { profile: 0, problem: 5, offer: 10, handoff: 17 }), outcome: "active" });
  });

  it("loses when the offer is lost, and changes nothing while it is still active", () => {
    const offer = sale("offer", null, { profile: 0, problem: 5, offer: 10 });

    expect(advanceSale(offer, turn({ kind: "message", negotiationOutcome: "lost" })).outcome).toBe("lost");
    expect(advanceSale(offer, turn({ kind: "message", negotiationOutcome: "active" }))).toEqual({ sale: offer, outcome: "active" });
  });

  it("opens the schedule gate when the report is approved, and loses when it is lost", () => {
    const handoff = sale("handoff", "report", { profile: 0, problem: 5, offer: 10 });

    expect(advanceSale(handoff, turn({ kind: "diagnosis", levelId: 5, report: { approved: true, lost: false } })).sale.gate).toBe("schedule");
    expect(advanceSale(handoff, turn({ kind: "diagnosis", levelId: 5, report: { approved: false, lost: true } })).outcome).toBe("lost");
  });

  it("keeps the report gate on a message", () => {
    const handoff = sale("handoff", "report", { profile: 0, problem: 5, offer: 10 });

    expect(advanceSale(handoff, turn({ kind: "message", levelId: 5 }))).toEqual({ sale: handoff, outcome: "active" });
  });

  it("wins when the scheduled slot fits, and keeps waiting when it does not", () => {
    const schedule = sale("handoff", "schedule", { profile: 0, problem: 5, offer: 10 });

    expect(advanceSale(schedule, turn({ kind: "schedule", levelId: 5, slotFits: true })).outcome).toBe("won");
    expect(advanceSale(schedule, turn({ kind: "schedule", levelId: 5, slotFits: false }))).toEqual({ sale: schedule, outcome: "active" });
  });

  it("plays a whole level 4 sale from the profile to the win", () => {
    let current = EMPTY_SALE;
    const steps = [
      turn({ kind: "message", profileClosed: true, messages: 3 }),
      turn({ kind: "qualify", fits: true, messages: 3 }),
      turn({ kind: "message", diagnosisMoment: "ready", messages: 8 }),
      turn({ kind: "offer", messages: 10 }),
      turn({ kind: "message", negotiationOutcome: "won", messages: 12 }),
    ];
    const outcomes = steps.map((step) => {
      const result = advanceSale(current, step);
      current = result.sale;
      return result.outcome;
    });

    expect(outcomes).toEqual(["active", "active", "active", "active", "won"]);
  });

  it("never mutates the sale or the turn it receives", () => {
    const offer = sale("offer", null, { profile: 0, problem: 5, offer: 10 });
    const before = structuredClone(offer);

    advanceSale(offer, turn({ kind: "message", negotiationOutcome: "won", levelId: 5 }));

    expect(offer).toEqual(before);
  });
});

describe("momentHistory", () => {
  const history: SimulationHistoryMessage[] = Array.from({ length: 12 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    content: `mensagem ${index}`,
  }));

  it("returns the whole conversation while the profile is open", () => {
    expect(momentHistory(EMPTY_SALE, history)).toEqual(history);
  });

  it("starts the offer moment with the offer message itself", () => {
    const offer = sale("offer", null, { profile: 0, problem: 5, offer: 10 });

    expect(momentHistory(offer, history)).toEqual(history.slice(10));
    expect(momentHistory(offer, history)[0]).toBe(history[10]);
  });

  it("returns the whole conversation in the handoff, because the report is about all of it", () => {
    expect(momentHistory(sale("handoff", "report", { profile: 0, problem: 5, offer: 8, handoff: 11 }), history)).toEqual(history);
  });
});
