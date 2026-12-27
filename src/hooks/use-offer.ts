"use client";

import { useState } from "react";
import { buildOfferMessage, offerPending, visibleNegotiation } from "@/helpers/game/level-three-progress";
import type { AttemptView, LevelOneSeller } from "@/types/simulation";
import type { ChatMessage } from "@/types/simulation-ui";

// Level 3: the seller opens the negotiation by sending the offer. The click stays in this page: it costs no message and no AI call,
// and the objection the lead already wrote waits for it. At Level 4 the offer is a turn recorded on the server, so nothing here applies.
export function useOffer(attempt: AttemptView, leadName: string | undefined, seller: LevelOneSeller | undefined) {
  const [sentId, setSentId] = useState<string | null>(null);
  const negotiation = visibleNegotiation(attempt);
  const message = attempt.levelId === 3 && negotiation && attempt.messages.length > 0 ? buildOfferMessage({ leadName, seller, offer: negotiation.offer }) : null;
  // An opened attempt with no case has no offer to wait for.
  const pending = offerPending(attempt) && sentId !== attempt.id && (attempt.messages.length === 0 || message !== null);
  return {
    pending,
    message,
    // The case's idea answers an objection the seller has not read yet.
    negotiation: pending && negotiation ? { ...negotiation, hint: null } : negotiation,
    send: () => setSentId(attempt.id),
    conversation: (messages: ChatMessage[]): ChatMessage[] => {
      if (pending) return [];
      return message ? [{ id: "offer", role: "user", content: message }, ...messages] : messages;
    },
  };
}
