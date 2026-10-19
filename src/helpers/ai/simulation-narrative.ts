import type { SimulationEvaluation } from "@/types/domain";

// Finite factual contract: a provider may select tone, never invent a paraphrase of a fact.
export function authorizedNarratives(evaluation: SimulationEvaluation) {
  return { leadReplyText: [evaluation.leadReplyText, `Entendi. ${evaluation.leadReplyText}`],
    feedback: [evaluation.feedback] };
}
