import "server-only";
import { z } from "zod";
import {
  buildLevelTwoIntentPrompt,
  buildLevelTwoOpeningPrompt,
  buildLevelTwoReplyPrompt,
  type LevelTwoFacts,
} from "@/helpers/ai/level-two-prompts";
import {
  offersTooEarly,
  openingKeepsCaseHidden,
  readLevelTwoIntents,
  realisticImpact,
  requestedDiagnosisFactIds,
  revealedDiagnosisFacts,
  summaryOutcome,
  summaryParts,
  toldDiagnosisFacts,
  wrongGuesses,
} from "@/helpers/game/diagnosis-evidence";
import {
  classifyMessage,
  firstModelThatSucceeds,
  streamFirstLeadReply,
  streamLeadText,
  type ClassifyOptions,
  type ReplyOptions,
} from "@/lib/ai/lead-conversation";
import type { generateLevelOneReply } from "@/lib/ai/level-one";
import {
  diagnosisCaseSchema,
  levelTwoIntentsSchema,
} from "@/lib/validation/simulation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { SimulationInput } from "@/types/domain";
import type {
  DiagnosisCase,
  LevelTwoIntents,
  PedagogyScenario,
} from "@/types/pedagogy";
import type { SimulationPersonaContext } from "@/types/simulation";

const openingSchema = z
  .object({
    diagnosis: diagnosisCaseSchema,
    leadReplyText: z.string().trim().min(1).max(4_000),
  })
  .strict();
// The reply is only text: which facts it tells is decided on the server, so the provider gets a single required field.
const replySchema = z
  .object({
    leadReplyText: z.string().trim().min(1).max(4_000),
  })
  .strict();

type LevelTwoScenario = PedagogyScenario & { diagnosis: DiagnosisCase };

function levelTwoScenario(input: SimulationInput): LevelTwoScenario {
  const scenario = input.scenario;
  if (!scenario?.diagnosis)
    throw new Error("Level two scenario lacks diagnosis facts");
  return { ...scenario, diagnosis: scenario.diagnosis };
}

function revealedFacts(
  diagnosis: DiagnosisCase,
  revealedFactIds: string[],
): LevelTwoFacts {
  const facts = revealedDiagnosisFacts(diagnosis, revealedFactIds);
  return {
    "pain-cause": facts.cause,
    "pain-consequence": facts.consequence,
    "pain-impact": facts.impact,
  };
}

// The opening is one call: its text stays private until the case is checked, so an invalid opening only costs that model.
export async function generateLevelTwoOpening(
  input: {
    scenario: PedagogyScenario;
    personaContext: SimulationPersonaContext;
    sessionId: string;
  },
  options: { actor?: CurrentActor },
): Promise<{
  diagnosis: DiagnosisCase;
  leadReplyText: string;
  usage: AiAttemptUsage;
  model: string;
}> {
  const { system, prompt } = buildLevelTwoOpeningPrompt({
    persona: input.personaContext,
    scenario: input.scenario,
  });
  return firstModelThatSucceeds(undefined, async (candidate) => {
    const result = await streamLeadText(candidate, openingSchema, {
      actor: options.actor,
      sessionId: input.sessionId,
      system,
      prompt,
    });
    const diagnosis = {
      ...result.diagnosis,
      impact: realisticImpact(result.diagnosis.impact),
    };
    // The first figure is checked too: an opening that already told it would contradict the adjusted case.
    const keepsHidden = (version: DiagnosisCase) =>
      openingKeepsCaseHidden(version, result.leadReplyText);
    if (!keepsHidden(result.diagnosis) || !keepsHidden(diagnosis))
      throw new Error("Level two opening reveals the case");
    return { ...result, diagnosis };
  });
}

export async function classifyLevelTwoIntents(
  input: SimulationInput,
  options: ClassifyOptions,
): Promise<{
  intents: LevelTwoIntents;
  usage: AiAttemptUsage;
  model: string;
}> {
  const { diagnosis } = levelTwoScenario(input);
  const { system, prompt } = buildLevelTwoIntentPrompt({
    diagnosis,
    message: input.message,
    history: input.confirmedHistory ?? [],
  });
  const result = await classifyMessage(
    { schema: levelTwoIntentsSchema, system, prompt, sessionId: input.sessionId },
    options,
  );
  return { ...result, intents: readLevelTwoIntents(result.intents, diagnosis) };
}

export async function generateLevelTwoReply(
  input: SimulationInput,
  options: ReplyOptions,
): ReturnType<typeof generateLevelOneReply> {
  const scenario = levelTwoScenario(input);
  const intents = input.diagnosisIntents;
  if (!intents) throw new Error("Level two reply requires classified intents");
  // Summary and offer are judged on the evidence known before this message.
  const evidence = {
    levelId: input.levelId,
    scenario,
    previousEvidence: input.previousEvidence ?? [],
    sourceTurnId: input.sourceTurnId ?? input.sessionId,
    message: input.message,
    diagnosisIntents: intents,
  };
  const summary = summaryOutcome(evidence);
  // A rude message is refused by the rules even when its summary is right, so the lead does not confirm it.
  const { system, prompt } = buildLevelTwoReplyPrompt({
    persona: options.personaContext,
    scenario,
    facts: revealedFacts(scenario.diagnosis, options.revealedFactIds),
    requestedFactIds: requestedDiagnosisFactIds(intents.asked),
    summary: summary === "confirmed" && !intents.respectful ? null : summary,
    summaryParts: summaryParts(evidence),
    wrongGuesses: wrongGuesses(evidence),
    earlyOffer: offersTooEarly(evidence),
    history: input.confirmedHistory ?? [],
    message: input.message,
  });
  return streamFirstLeadReply(replySchema, input.sessionId, options, { system, prompt }, (result) => {
    const told = toldDiagnosisFacts({
      diagnosis: scenario.diagnosis,
      asked: intents.asked,
      leadReplyText: result.leadReplyText,
    });
    return {
      ...result,
      disclosures: told.map(({ factId, quote }) => ({
        factId,
        state: "confirmed" as const,
        quote,
      })),
      disclosedFactIds: [...new Set(told.map(({ factId }) => factId))],
      feedbackOnlyFactIds: [],
      ttfbMs: result.usage.ttfbMs,
    };
  });
}
