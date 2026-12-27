import { MAX_NEGOTIATION_MESSAGES, NEGOTIATION_STAGES } from "@/constants/pedagogy";
import { lowerInitial, sellerGreeting } from "@/helpers/game/level-one-progress";
import { leadFirstName, startsUpper } from "@/helpers/game/level-two-progress";
import { needsLeadOpening } from "@/helpers/game/scenarios";
import type { GamePhase } from "@/types/domain";
import type { NegotiationMistake, NegotiationOffer } from "@/types/pedagogy";
import type { AttemptNegotiation, AttemptView, LevelOneSeller } from "@/types/simulation";

type NegotiationStageId = AttemptNegotiation["stages"][number]["id"];
type NegotiationPanelModel = {
  stages: Array<{ id: NegotiationStageId; label: string; done: boolean }>;
  ideas: string[];
  answering: boolean;
};

const reaisFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatPrice = (value: number) => reaisFormat.format(value);

// The lead's first name inside a sentence, or "o lead" when the name is unknown.
export function leadRef(name: string | null | undefined): string {
  return leadFirstName(name) ?? "o lead";
}

// The case keeps the ideas of a stage in one text, one per line.
export const ideaLines = (text: string | null) => text?.split("\n").filter(Boolean) ?? [];

// Ideas follow the seller's last message; after a reload the case's own take their place. None once the reason is
// known, in the challenge, or after the attempt ended. The answer stage asks for the condition instead.
export function buildNegotiationPanel(negotiation: AttemptNegotiation, phase: GamePhase, ideas: string[] | null = null): NegotiationPanelModel {
  const done = new Set(negotiation.stages.filter((stage) => stage.done).map((stage) => stage.id));
  const open = negotiation.result === null;
  const reasonDone = done.has("reason");
  const shown = ideas && ideas.length > 0 ? ideas : ideaLines(negotiation.hint);
  return {
    stages: NEGOTIATION_STAGES.map(({ id, label }) => ({ id, label, done: done.has(id) })),
    ideas: open && phase === "simulation" && !reasonDone ? shown.map(startsUpper) : [],
    answering: open && reasonDone && !done.has("answer"),
  };
}

// The server writes the notice while the match runs; a notice from an ended match is not shown again. null outside the negotiation,
// which at level four begins with the offer: there the notices come from the rules of the other moments.
export function negotiationNotices(attempt: Pick<AttemptView, "levelId" | "negotiation" | "sale" | "status">): string[] | null {
  if (attempt.levelId !== 3 && attempt.sale?.moment !== "offer") return null;
  const notice = attempt.negotiation?.notice;
  return attempt.status === "active" && notice ? [notice] : [];
}

// The case stays hidden until the lead opens the conversation: the offer and the conditions come with the opening.
export function visibleNegotiation(attempt: Pick<AttemptView, "levelId" | "status" | "messages" | "negotiation">): AttemptNegotiation | null {
  if (needsLeadOpening(attempt)) return null;
  return attempt.negotiation ?? null;
}

// What the offer says after the product, one item per line. The message, the prompts and the rules read the same lines.
export function offerTermLines({ payment, delivery }: Pick<NegotiationOffer, "payment" | "delivery">): string[] {
  return [payment ? `Pagamento: ${payment}` : "", delivery ? `Entrega: ${delivery}` : ""].filter(Boolean);
}
export const offerLines = (offer: Omit<NegotiationOffer, "product">): string[] => [`Valor: ${formatPrice(offer.price)}`, ...offerTermLines(offer)];

type OfferMessage = { leadName?: string; seller?: LevelOneSeller; offer: AttemptNegotiation["offer"]; midConversation?: boolean };

// A reserve case already calls its product a proposal. In the middle of a conversation the seller has already said who they are.
export function buildOfferMessage({ leadName, seller, offer, midConversation }: OfferMessage): string {
  const product = lowerInitial(offer.product.trim());
  const proposal = /^proposta\b/i.test(product) ? product : `proposta de ${product}`;
  const heard = startsUpper([leadFirstName(leadName), "pelo que você me contou"].filter(Boolean).join(", "));
  return [midConversation ? `${heard}, preparei esta ${proposal}:` : `${sellerGreeting(leadName, seller)} Segue a sua ${proposal}:`, ...offerLines(offer), "O que você achou?"].join("\n");
}

// Any message from the seller, or the end of the attempt, proves that the offer was sent.
export function offerPending(attempt: Pick<AttemptView, "levelId" | "status" | "messages">): boolean {
  return attempt.levelId === 3 && attempt.status === "active" && !attempt.messages.some((message) => message.role === "user");
}

const GRAVE_LOSS_RULES: Partial<Record<NegotiationMistake["kind"], (lead: string) => string>> = {
  "early-discount": (lead) => `A partida acabou quando você ofereceu desconto antes de descobrir o motivo real que ${lead} tinha.`,
  confrontation: (lead) => `A partida acabou quando sua resposta discutiu a preocupação que ${lead} trouxe.`,
};

// The rule the seller missed. A time-out and a prompt injection are explained by the termination notice, not here.
export function negotiationLossRule(attempt: Pick<AttemptView, "phase" | "status" | "terminationReason" | "lead" | "negotiation">): string | null {
  if (attempt.status !== "game_over" || attempt.terminationReason) return null;
  // At level five the match can still be lost after the lead is convinced.
  if (attempt.negotiation?.stages.some(({ id, done }) => id === "answer" && done)) return null;
  const lead = leadRef(attempt.lead?.name);
  const last = attempt.negotiation?.result?.mistakes.at(-1);
  const grave = attempt.phase === "boss" && last ? GRAVE_LOSS_RULES[last.kind] : undefined;
  return grave ? grave(lead) : `Você usou as ${MAX_NEGOTIATION_MESSAGES} mensagens sem convencer ${lead}.`;
}
