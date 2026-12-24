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
} from "@/helpers/game/scenarios";
import { generateLevelOneOpening } from "@/lib/ai/level-one";
import { generateLevelTwoOpening } from "@/lib/ai/level-two";
import { readJourneyV2 } from "@/lib/supabase/journey-store";
import {
  commitSimulationOpening,
  getPreviousSimulationLead,
  prepareSimulationOpening,
} from "@/lib/supabase/simulation-store";
import type { CurrentActor } from "@/types/auth";
import type { DiagnosisCase, PedagogyScenario } from "@/types/pedagogy";
import type { AttemptView, SimulationPersonaContext } from "@/types/simulation";

const defaults = {
  prepareSimulationOpening,
  commitSimulationOpening,
  getPreviousSimulationLead,
  readJourneyV2,
  generateLevelOneOpening,
  generateLevelTwoOpening,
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
  const [previous, journey] = await Promise.all([
    dependencies.getPreviousSimulationLead(actor, { levelId, sessionId }),
    dependencies.readJourneyV2(actor),
  ]);
  const mismatch = levelId === 1 && drawLeadMismatch({ seed, phase, journey });
  const drawnSegment = drawIcpSegment({ seed, mismatch, tenantConfig });
  const qualifiedLead =
    levelId === 2
      ? {
          segment: drawnSegment ?? "B2B",
          need: drawPainPoint({
            journey,
            painPoints: tenantConfig.productPainPoints,
          }),
        }
      : undefined;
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
  dependencies: SimulationOpeningDependencies,
): Promise<{
  scenario: PedagogyScenario;
  opening: { text: string; model: string };
}> {
  const {
    diagnosis,
    leadReplyText,
    model,
  }: { diagnosis: DiagnosisCase; leadReplyText: string; model: string } =
    await dependencies.generateLevelTwoOpening(
      { scenario, personaContext, sessionId },
      { actor },
    );
  return {
    scenario: { ...scenario, diagnosis },
    opening: { text: leadReplyText, model },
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
