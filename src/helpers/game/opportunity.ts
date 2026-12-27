import type { SimulationHistoryMessage } from "@/types/domain";
import type { SaleGate, SaleMoment, SaleProgress, SaleTurnFacts } from "@/types/pedagogy";
import type { TurnKind } from "@/types/simulation";

type SaleOutcome = "active" | "won" | "lost";
export type SaleStep = { sale: SaleProgress; outcome: SaleOutcome };
type SaleHandler = (sale: SaleProgress, turn: SaleTurnFacts) => SaleStep;

export const EMPTY_SALE: SaleProgress = { moment: "profile", gate: null, startedAt: { profile: 0 } };

const OPEN_TURNS: ReadonlySet<TurnKind> = new Set<TurnKind>(["message"]);
const GATE_TURNS: Record<SaleGate, ReadonlySet<TurnKind>> = {
  decide: new Set<TurnKind>(["qualify", "disqualify"]),
  "send-offer": new Set<TurnKind>(["offer"]),
  report: new Set<TurnKind>(["diagnosis", "message"]),
  schedule: new Set<TurnKind>(["schedule"]),
};

export function saleAccepts(sale: SaleProgress, kind: TurnKind): boolean {
  return (sale.gate ? GATE_TURNS[sale.gate] : OPEN_TURNS).has(kind);
}

const stay = (sale: SaleProgress): SaleStep => ({ sale, outcome: "active" });
const end = (sale: SaleProgress, outcome: Exclude<SaleOutcome, "active">): SaleStep => ({ sale, outcome });
const withGate = (sale: SaleProgress, gate: SaleGate): SaleProgress => ({ ...sale, gate });
const enter = (sale: SaleProgress, moment: SaleMoment, startedAt: number): SaleProgress => ({
  moment, gate: null, startedAt: { ...sale.startedAt, [moment]: startedAt },
});

// The gate the seller has to answer before the conversation goes on.
const GATE_HANDLERS: Record<SaleGate, SaleHandler> = {
  decide: (sale, turn) => {
    if (turn.kind === "disqualify") return turn.fits ? end(sale, "lost") : end(sale, "won");
    return turn.fits ? stay(enter(sale, "problem", turn.messages)) : end(sale, "lost");
  },
  "send-offer": (sale, turn) => stay(enter(sale, "offer", turn.messages - 2)),
  report: (sale, turn) => {
    if (turn.report?.approved) return stay(withGate(sale, "schedule"));
    return turn.report?.lost ? end(sale, "lost") : stay(sale);
  },
  schedule: (sale, turn) => (turn.slotFits ? end(sale, "won") : stay(sale)),
};

// Messages that move a moment without a gate: each one judged by the rules of its moment.
const MOMENT_HANDLERS: Record<SaleMoment, SaleHandler> = {
  profile: (sale, turn) => (turn.profileClosed ? stay(withGate(sale, "decide")) : stay(sale)),
  problem: (sale, turn) => {
    if (turn.diagnosisMoment === "closed") return end(sale, "lost");
    return turn.diagnosisMoment === "ready" ? stay(withGate(sale, "send-offer")) : stay(sale);
  },
  offer: (sale, turn) => {
    if (turn.negotiationOutcome === "lost") return end(sale, "lost");
    if (turn.negotiationOutcome !== "won") return stay(sale);
    if (turn.levelId === 5) return stay(withGate(enter(sale, "handoff", turn.messages), "report"));
    return end(sale, "won");
  },
  handoff: (sale) => stay(sale),
};

export function advanceSale(sale: SaleProgress, turn: SaleTurnFacts): SaleStep {
  if (!saleAccepts(sale, turn.kind)) return stay(sale);
  return sale.gate ? GATE_HANDLERS[sale.gate](sale, turn) : MOMENT_HANDLERS[sale.moment](sale, turn);
}

// The messages of the current moment: from where it started, or from the first message when it has no start. The handoff is about all of them.
export function momentHistory(sale: SaleProgress, history: SimulationHistoryMessage[]): SimulationHistoryMessage[] {
  return sale.moment === "handoff" ? history : history.slice(sale.startedAt[sale.moment] ?? 0);
}
