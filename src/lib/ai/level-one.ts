import "server-only";
import { z } from "zod";
import {
  buildLevelOneIntentPrompt,
  buildLevelOneOpeningPrompt,
  buildLevelOneReplyPrompt,
} from "@/helpers/ai/level-one-prompts";
import {
  purchaseUseAnswers,
  requestedIcpFactIds,
  revealedIcpFacts,
  validatedDisclosureFactIds,
  withCurrentReplyQuote,
} from "@/helpers/game/icp-evidence";
import {
  classifyMessage,
  firstModelThatSucceeds,
  streamFirstLeadReply,
  streamLeadText,
  type ClassifyOptions,
  type ReplyOptions,
} from "@/lib/ai/lead-conversation";
import { levelOneIntentsSchema } from "@/lib/validation/simulation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { SimulationInput } from "@/types/domain";
import type {
  LevelOneDisclosure,
  LevelOneIntents,
  PedagogyScenario,
} from "@/types/pedagogy";
import type { SimulationPersonaContext } from "@/types/simulation";

// Groq only accepts schemas where every field is required, so optional values use catch, which keeps the field required.
const disclosureSchema = z
  .object({
    factId: z.string().trim().min(1).max(40),
    state: z.enum(["confirmed", "denied", "unclear"]),
    quote: z.string().trim().max(240).catch(""),
  })
  .strict();
// Optional information: an invalid value must not cost the player the lead's reply. The order matters: the model judges the
// sentence before it names who will use the purchase.
const purchaseSchema = z
  .object({
    quote: z.string().trim().max(240),
    topic: z.enum(["who-will-use", "delivery", "who-decides", "other"]),
    tone: z.enum(["stated", "question", "hypothesis", "doubt"]),
    use: z.enum(["company-use", "personal-use", "company", "not-said"]),
  })
  .catch({ quote: "", topic: "other", tone: "stated", use: "not-said" });
const replySchema = z
  .object({
    leadReplyText: z.string().trim().min(1).max(4_000),
    disclosures: z.array(disclosureSchema).max(5).catch([]),
    purchase: purchaseSchema,
  })
  .strict();

function scenarioIcp(input: SimulationInput) {
  const icp = input.scenario?.icp;
  if (!icp) throw new Error("Level one scenario lacks ICP facts");
  return icp;
}

export async function classifyLevelOneIntents(
  input: SimulationInput,
  options: ClassifyOptions,
): Promise<{ intents: LevelOneIntents; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildLevelOneIntentPrompt({
    criteria: scenarioIcp(input).criteria,
    message: input.message,
    history: input.confirmedHistory ?? [],
  });
  return classifyMessage(
    { schema: levelOneIntentsSchema, system, prompt, sessionId: input.sessionId },
    options,
  );
}

export async function generateLevelOneReply(
  input: SimulationInput,
  options: ReplyOptions,
): Promise<{
  leadReplyText: string;
  disclosures: LevelOneDisclosure[];
  disclosedFactIds: string[];
  feedbackOnlyFactIds: string[];
  usage: AiAttemptUsage;
  model: string;
  ttfbMs: number | null;
}> {
  const scenario = input.scenario as PedagogyScenario;
  const scenarioWithIcp = { ...scenario, icp: scenarioIcp(input) };
  const requestedFactIds = requestedIcpFactIds(
    scenarioWithIcp.icp,
    input.intents?.asked ?? [],
  );
  const { system, prompt } = buildLevelOneReplyPrompt({
    persona: options.personaContext,
    scenario: scenarioWithIcp,
    facts: revealedIcpFacts(
      scenarioWithIcp,
      options.revealedFactIds,
      input.tenantConfig.averageTicket,
    ),
    history: input.confirmedHistory ?? [],
    message: input.message,
    requestedFactIds,
  });
  return streamFirstLeadReply(replySchema, input.sessionId, options, { system, prompt }, (result) => {
    const listed = withCurrentReplyQuote(
      scenarioWithIcp.icp,
      result.disclosures,
      result.leadReplyText,
      requestedFactIds,
    );
    const validated = new Set(
      input.intents
        ? validatedDisclosureFactIds({
            scenario: scenarioWithIcp,
            intents: input.intents,
            disclosures: listed,
            leadReplyText: result.leadReplyText,
          })
        : [],
    );
    const inferred = purchaseUseAnswers(
      scenarioWithIcp.icp,
      result.purchase,
      result.leadReplyText,
    ).filter(({ factId }) => !validated.has(factId));
    const inferredFactIds = inferred.map(({ factId }) => factId);
    const replaced = new Set(inferredFactIds);
    const disclosures = [
      ...listed.filter(({ factId }) => !replaced.has(factId)),
      ...inferred,
    ];
    const disclosedFactIds = [...validated, ...inferredFactIds];
    const allowedFactIds = new Set(
      requestedIcpFactIds(scenarioWithIcp.icp, [
        "segment",
        "size",
        "redFlag:0",
        "redFlag:1",
        "redFlag:2",
      ]),
    );
    const disclosed = new Set(disclosedFactIds);
    const feedbackOnlyFactIds = [
      ...new Set(
        disclosures
          .filter((disclosure) => {
            const quote = disclosure.quote.trim();
            return (
              quote.length > 0 &&
              quote.length <= 240 &&
              result.leadReplyText.includes(quote) &&
              allowedFactIds.has(disclosure.factId) &&
              !disclosed.has(disclosure.factId)
            );
          })
          .map((disclosure) => disclosure.factId),
      ),
    ];
    return {
      ...result,
      disclosures,
      disclosedFactIds,
      feedbackOnlyFactIds,
      ttfbMs: result.usage.ttfbMs,
    };
  });
}

export async function generateLevelOneOpening(
  input: {
    scenario: PedagogyScenario;
    personaContext: SimulationPersonaContext;
    sessionId: string;
  },
  options: { actor?: CurrentActor; onPartial?: ReplyOptions["onPartial"] },
): Promise<{ leadReplyText: string; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildLevelOneOpeningPrompt({
    persona: input.personaContext,
    scenario: input.scenario,
  });
  return firstModelThatSucceeds(undefined, (candidate) =>
    streamLeadText(candidate, replySchema, {
      actor: options.actor,
      sessionId: input.sessionId,
      system,
      prompt,
      onPartial: options.onPartial,
    }),
  );
}
