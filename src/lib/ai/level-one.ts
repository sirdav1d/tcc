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
  RepeatedReply,
  streamFirstLeadReply,
  streamLeadText,
  type ClassifyOptions,
  type ReplyOptions,
} from "@/lib/ai/lead-conversation";
import { levelOneIntentsSchema } from "@/lib/validation/simulation";
import { claimsNoHurry, isNoAnswer, linesOfLead, repeatsLead } from "@/helpers/game/lead-line";
import { deniesPurchase } from "@/helpers/game/opportunity-record";
import { missesNumber } from "@/helpers/game/opportunity-reserve";
import { askedStages, asksAboutProblem } from "@/helpers/game/seller-question";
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
    { ...options, inSale: Boolean(input.scenario?.sale) },
  );
}

// The AI often gives the answer and forgets to list it. The quote is looked for in the reply, as one that is not there.
function withForgotten(disclosures: LevelOneDisclosure[], requestedFactIds: string[]): LevelOneDisclosure[] {
  const listed = new Set(disclosures.map(({ factId }) => factId));
  return [...disclosures, ...requestedFactIds.filter((factId) => !listed.has(factId)).map((factId) => ({ factId, state: "unclear" as const, quote: factId }))];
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
    complaint: scenario.sale && asksAboutProblem(input.message) ? scenario.leadCase?.complaint : undefined,
    routine: scenario.sale && askedStages(input.message).has("today") ? scenario.leadCase?.routine : undefined,
  });
  const history = input.confirmedHistory ?? [];
  const heard = [input.message, ...history.map(({ content }) => content)];
  const inSale = Boolean(scenario.sale);
  return streamFirstLeadReply(replySchema, input.sessionId, { ...options, inSale }, { system, prompt }, (result) => {
    if (deniesPurchase(result.leadReplyText, scenario, heard)) throw new Error("Lead reply denies the case");
    const listed = withCurrentReplyQuote(
      scenarioWithIcp.icp,
      inSale ? withForgotten(result.disclosures, requestedFactIds) : result.disclosures,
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
          }).filter((factId) => !inSale || !missesNumber(result.leadReplyText, factId, scenarioWithIcp.icp))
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
    // A reply that owes an answer gives way to the written one, so in a sale only the others are refused.
    const isFinal = !inSale || requestedFactIds.some((factId) => !disclosed.has(factId));
    if (!isFinal && (claimsNoHurry(result.leadReplyText, scenario) || isNoAnswer(result.leadReplyText, { message: input.message, history }))) throw new Error("Lead reply strays from the case");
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
    const reply = {
      ...result,
      disclosures,
      disclosedFactIds,
      feedbackOnlyFactIds,
      ttfbMs: result.usage.ttfbMs,
    };
    const asksAgain = requestedFactIds.length > 0 || asksAboutProblem(input.message);
    if (!isFinal && !asksAgain && repeatsLead(result.leadReplyText, linesOfLead(history))) throw new RepeatedReply(reply);
    return reply;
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
