import "server-only";
import {
  LEVEL_ONE_BUYER_ROLES,
  LEVEL_ONE_CONSUMER_ROLES,
} from "@/constants/personas";
import { buildLevelOneOpeningFallback } from "@/helpers/ai/level-one-prompts";
import {
  buildLeadIdentity,
  buildSimulationPersonaContext,
} from "@/helpers/game/personas";
import {
  createPedagogyScenario,
  drawIcpSegment,
  drawLeadMismatch,
  drawPainPoint,
  drawRequestFits,
} from "@/helpers/game/scenarios";
import { generateLeadCase } from "@/lib/ai/diagnosis";
import { generateLevelOneOpening } from "@/lib/ai/level-one";
import { readJourneyV2 } from "@/lib/supabase/journey-store";
import {
  commitSimulationOpening,
  getPreviousSimulationLead,
  getRecentLeadOpenings,
  prepareSimulationOpening,
} from "@/lib/supabase/simulation-store";
import type { CurrentActor } from "@/types/auth";
import type { Company } from "@/helpers/ai/diagnosis-prompts";
import type { PedagogyScenario } from "@/types/pedagogy";
import type { AttemptView, SimulationPersonaContext } from "@/types/simulation";

const defaults = {
  prepareSimulationOpening,
  commitSimulationOpening,
  getPreviousSimulationLead,
  getRecentLeadOpenings,
  readJourneyV2,
  generateLevelOneOpening,
  generateLeadCase,
};
export type SimulationOpeningDependencies = typeof defaults;
type OpeningEvents = {
  onLead?: (lead: { name: string }) => void;
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>;
};

export async function openSimulationConversation(
  input: { actor: CurrentActor; sessionId: string },
  events: OpeningEvents = {},
  dependencies: SimulationOpeningDependencies = defaults,
): Promise<{ attempt: AttemptView; openingText?: string }> {
  const { actor, sessionId } = input;
  const prepared = await dependencies.prepareSimulationOpening(
    actor,
    sessionId,
  );
  if (prepared.kind === "opened") return { attempt: prepared.attempt };
  const { seed, levelId, phase, tenantConfig } =
    prepared.context.scenarioSnapshot;
  const [previous, journey, recentOpenings] = await Promise.all([
    dependencies.getPreviousSimulationLead(actor, { levelId, sessionId }),
    dependencies.readJourneyV2(actor),
    levelId === 2
      ? dependencies.getRecentLeadOpenings(actor, sessionId)
      : Promise.resolve([]),
  ]);
  const mismatch = levelId === 1 && drawLeadMismatch({ seed, phase, journey });
  const drawnSegment = drawIcpSegment({ seed, mismatch, tenantConfig });
  const qualifiedLead =
    levelId === 2 ? { segment: drawnSegment ?? "B2B" } : undefined;
  const segment = qualifiedLead?.segment ?? drawnSegment;
  const lead = buildLeadIdentity({
    seed,
    levelId,
    exclude: previous ?? undefined,
    roles: segment === "B2C" ? LEVEL_ONE_CONSUMER_ROLES : LEVEL_ONE_BUYER_ROLES,
  });
  const persona = buildSimulationPersonaContext({ seed, levelId, phase, lead });
  const scenario = createPedagogyScenario({
    seed,
    levelId,
    phase,
    mismatch,
    tenantConfig,
    createdAt: prepared.attempt.serverNow,
    contact: lead,
    qualifiedLead,
  });
  events.onLead?.({ name: lead.name });
  const drawn =
    levelId === 2
      ? await generateLevelTwoOpeningDraw(
          actor,
          sessionId,
          scenario,
          persona,
          {
            company: tenantConfig,
            pain: drawPainPoint({
              journey,
              painPoints: tenantConfig.productPainPoints,
            }),
            requestFits: drawRequestFits({ seed, phase, journey }),
            recentOpenings,
          },
          dependencies,
        )
      : {
          scenario,
          opening: await generateOpening(
            actor,
            sessionId,
            scenario,
            persona,
            events,
            dependencies,
          ),
        };
  const attempt = await dependencies.commitSimulationOpening(actor, {
    sessionId,
    persona,
    scenario: drawn.scenario,
    opening: drawn.opening,
  });
  // First write wins: another tab may have committed a different opening, so the committed message is the source of truth.
  const committed = attempt.messages.find(
    (message) => message.id === `${sessionId}:opening`,
  );
  return { attempt, openingText: committed?.content ?? drawn.opening.text };
}

// The case stays on the scenario: the opening text is the only part the browser receives. No template fallback: a failure rejects the opening.
async function generateLevelTwoOpeningDraw(
  actor: CurrentActor,
  sessionId: string,
  scenario: PedagogyScenario,
  personaContext: SimulationPersonaContext,
  draw: {
    company: Company;
    pain: string;
    requestFits: boolean;
    recentOpenings: string[];
  },
  dependencies: SimulationOpeningDependencies,
): Promise<{
  scenario: PedagogyScenario;
  opening: { text: string; model: string };
}> {
  const written = await dependencies.generateLeadCase(
    { ...draw, scenario, personaContext, sessionId },
    { actor },
  );
  return {
    scenario: { ...scenario, leadCase: written.leadCase },
    opening: { text: written.openingText, model: written.model },
  };
}

async function generateOpening(
  actor: CurrentActor,
  sessionId: string,
  scenario: PedagogyScenario,
  personaContext: SimulationPersonaContext,
  events: OpeningEvents,
  dependencies: SimulationOpeningDependencies,
): Promise<{ text: string; model: string }> {
  try {
    const { leadReplyText, model } = await dependencies.generateLevelOneOpening(
      { scenario, personaContext, sessionId },
      { actor, onPartial: events.onPartial },
    );
    return { text: leadReplyText, model };
  } catch (error) {
    console.error("Level one opening fell back to the template.", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return { text: buildLevelOneOpeningFallback(scenario), model: "template" };
  }
}
