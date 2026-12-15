import "server-only";
import { LEVEL_ONE_BUYER_ROLES, LEVEL_ONE_CONSUMER_ROLES } from "@/constants/personas";
import { buildLevelOneOpeningFallback } from "@/helpers/ai/level-one-prompts";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario, drawIcpSegment } from "@/helpers/game/scenarios";
import { generateLevelOneOpening } from "@/lib/ai/level-one";
import { commitSimulationOpening, getPreviousSimulationLead, prepareSimulationOpening } from "@/lib/supabase/simulation-store";
import type { CurrentActor } from "@/types/auth";
import type { PedagogyScenario } from "@/types/pedagogy";
import type { AttemptView, SimulationPersonaContext } from "@/types/simulation";

const defaults = { prepareSimulationOpening, commitSimulationOpening, getPreviousSimulationLead, generateLevelOneOpening };
export type SimulationOpeningDependencies = typeof defaults;
type OpeningEvents = { onLead?: (lead: { name: string }) => void; onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void> };

export async function openSimulationConversation(input: { actor: CurrentActor; sessionId: string }, events: OpeningEvents = {},
  dependencies: SimulationOpeningDependencies = defaults): Promise<{ attempt: AttemptView; openingText?: string }> {
  const { actor, sessionId } = input;
  const prepared = await dependencies.prepareSimulationOpening(actor, sessionId);
  if (prepared.kind === "opened") return { attempt: prepared.attempt };
  const { seed, levelId, phase, tenantConfig } = prepared.context.scenarioSnapshot;
  const segment = drawIcpSegment({ seed, phase, tenantConfig });
  const previous = await dependencies.getPreviousSimulationLead(actor, { levelId, sessionId });
  const lead = buildLeadIdentity({ seed, levelId, exclude: previous ?? undefined, roles: segment === "B2C" ? LEVEL_ONE_CONSUMER_ROLES : LEVEL_ONE_BUYER_ROLES });
  const persona = buildSimulationPersonaContext({ seed, levelId, phase, lead });
  const scenario = createPedagogyScenario({ seed, levelId, phase, tenantConfig, createdAt: prepared.attempt.serverNow, contact: lead });
  events.onLead?.({ name: lead.name });
  const opening = await generateOpening(actor, scenario, persona, events, dependencies);
  const attempt = await dependencies.commitSimulationOpening(actor, { sessionId, persona, scenario, opening });
  // First write wins: another tab may have committed a different opening, so the committed message is the source of truth.
  const committed = attempt.messages.find((message) => message.id === `${sessionId}:opening`);
  return { attempt, openingText: committed?.content ?? opening.text };
}

async function generateOpening(actor: CurrentActor, scenario: PedagogyScenario, personaContext: SimulationPersonaContext, events: OpeningEvents,
  dependencies: SimulationOpeningDependencies): Promise<{ text: string; model: string }> {
  try {
    const { leadReplyText, model } = await dependencies.generateLevelOneOpening({ scenario, personaContext }, { actor, onPartial: events.onPartial });
    return { text: leadReplyText, model };
  } catch (error) {
    console.error("Level one opening fell back to the template.", { errorName: error instanceof Error ? error.name : "unknown" });
    return { text: buildLevelOneOpeningFallback(scenario), model: "template" };
  }
}
