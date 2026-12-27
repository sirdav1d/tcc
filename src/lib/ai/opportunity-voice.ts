import "server-only";
import { NEGOTIATION_LEAD_TEMPERATURE } from "@/constants/ai";
import { buildSaleVoicePrompt, saleVoiceIsFair, voiceExamples, type SaleVoiceRequest } from "@/helpers/ai/opportunity-prompts";
import { plainProblem } from "@/helpers/game/lead-case";
import { caseDeadline, firstModelThatSucceeds, streamLeadText } from "@/lib/ai/lead-conversation";
import { saleVoiceSchema } from "@/lib/validation/simulation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { SaleVoice } from "@/types/pedagogy";
import type { SimulationPersonaContext } from "@/types/simulation";

// The case is already coherent, so one call is enough: the server checks the lines, and a refused voice goes to the next model.
export async function generateSaleVoice(
  input: Omit<SaleVoiceRequest, "persona"> & { personaContext: SimulationPersonaContext; sessionId: string },
  options: { actor?: CurrentActor },
): Promise<{ voice: SaleVoice; usage: AiAttemptUsage; model: string }> {
  const { skeleton, personaContext, sessionId } = input;
  const request = buildSaleVoicePrompt({ ...input, persona: personaContext });
  const usedLines = [...input.recentOpenings, ...Object.values(voiceExamples(skeleton, personaContext.persona.disc))];
  const assertInTime = caseDeadline();
  return firstModelThatSucceeds(undefined, async (candidate) => {
    assertInTime();
    const { leadReplyText, usage, model, ...written } = await streamLeadText(candidate, saleVoiceSchema, { actor: options.actor, sessionId, ...request, temperature: NEGOTIATION_LEAD_TEMPERATURE });
    // What the AI went on to tell belongs to the impact.
    const voice = { opening: leadReplyText, ...written, problem: plainProblem(written.problem) || written.problem };
    if (!saleVoiceIsFair(voice, skeleton, usedLines)) throw new Error("Sale voice cannot be played");
    return { voice, usage, model };
  });
}
