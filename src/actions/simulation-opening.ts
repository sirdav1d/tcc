import "server-only";
import { AI_BUSY_RETRY_MS, AI_BUSY_WAIT_LIMIT_MS } from "@/constants/ai";
import {
  LEVEL_ONE_BUYER_ROLES,
  LEVEL_ONE_CONSUMER_ROLES,
} from "@/constants/personas";
import { RESERVE_CASE_MODEL } from "@/constants/reserve-cases";
import { buildLevelOneOpeningFallback } from "@/helpers/ai/level-one-prompts";
import { reserveSaleVoice } from "@/helpers/ai/opportunity-prompts";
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
import { generateNegotiationCase } from "@/lib/ai/negotiation";
import { generateSaleVoice } from "@/lib/ai/opportunity-voice";
import { AiUsageError } from "@/lib/ai/usage-error";
import { drawConditions, drawOfferPrice } from "@/helpers/game/negotiation-case";
import { meetingSlots } from "@/helpers/game/handoff";
import { buildSaleSkeleton, withVoice } from "@/helpers/game/opportunity-case";
import { reserveLeadCase, reserveNegotiation } from "@/helpers/game/reserve-cases";
import { readJourneyV2 } from "@/lib/supabase/journey-store";
import {
  commitSimulationOpening,
  getPreviousSimulationLead,
  getRecentLeadOpenings,
  prepareSimulationOpening,
} from "@/lib/supabase/simulation-store";
import type { CurrentActor } from "@/types/auth";
import type { Company } from "@/helpers/ai/diagnosis-prompts";
import type { TenantConfig, UserJourney } from "@/types/domain";
import type { PedagogyScenario, SaleSkeleton } from "@/types/pedagogy";
import type { ArenaPhase, AttemptView, SimulationPersonaContext } from "@/types/simulation";

const defaults = {
  prepareSimulationOpening,
  commitSimulationOpening,
  getPreviousSimulationLead,
  getRecentLeadOpenings,
  readJourneyV2,
  generateLevelOneOpening,
  generateLeadCase,
  generateNegotiationCase,
  generateSaleVoice,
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
  // Levels two and three lead with a qualified lead, whose segment is drawn and whose case the AI writes.
  const qualifiedLevel = levelId === 2 || levelId === 3;
  const [previous, journey, recentOpenings] = await Promise.all([
    dependencies.getPreviousSimulationLead(actor, { levelId, sessionId }),
    dependencies.readJourneyV2(actor),
    levelId === 1
      ? Promise.resolve([])
      : dependencies.getRecentLeadOpenings(actor, sessionId),
  ]);
  // Levels four and five have their whole case before anyone speaks, and the lead is who the case says.
  const sale =
    levelId === 4 || levelId === 5
      ? buildSaleSkeleton({ seed, levelId, phase, journey, tenantConfig })
      : null;
  const mismatch = levelId === 1 && drawLeadMismatch({ seed, phase, journey });
  const drawnSegment =
    sale?.icp.segment ?? drawIcpSegment({ seed, mismatch, tenantConfig });
  const qualifiedLead =
    qualifiedLevel || sale ? { segment: drawnSegment ?? "B2B" } : undefined;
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
    contact: lead,
    qualifiedLead,
  });
  events.onLead?.({ name: lead.name });
  const drawn = await drawOpening(
    {
      actor,
      sessionId,
      scenario,
      persona,
      seed,
      phase,
      journey,
      tenantConfig,
      recentOpenings,
      sale,
      startedAt: prepared.attempt.serverNow,
    },
    events,
    dependencies,
  );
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

// Another call of this user is open or being settled: it ends soon, or is released once it is found abandoned. A try that took long
// before it was left pending is this opening's own call, which would not be released in time.
const isBusy = (error: unknown, elapsedMs: number) => error instanceof AiUsageError
  && (error.code === "ai-operation-active" || (error.code === "ai-usage-pending" && elapsedMs < AI_BUSY_RETRY_MS));

// The conversation always opens: when the AI cannot write the case, a written one takes its place. The monthly limit still reaches the
// seller, because the next message would be refused for it.
async function writtenOrReserve<T>(write: () => Promise<T>, reserve: () => T): Promise<T> {
  const giveUpAt = Date.now() + AI_BUSY_WAIT_LIMIT_MS;
  for (;;) {
    const startedAt = Date.now();
    try {
      return await write();
    } catch (error) {
      if (error instanceof AiUsageError && error.code === "ai-limit-reached") throw error;
      if (!isBusy(error, Date.now() - startedAt) || Date.now() + AI_BUSY_RETRY_MS > giveUpAt) {
        console.error("Opening case fell back to the reserve.", { errorName: error instanceof Error ? error.name : typeof error });
        return reserve();
      }
    }
    await new Promise((resolve) => setTimeout(resolve, AI_BUSY_RETRY_MS));
  }
}

// The case stays on the scenario: the opening text is the only part the browser receives.
type CaseDraw = { scenario: PedagogyScenario; opening: { text: string; model: string } };
function attachCase(scenario: PedagogyScenario, written: { openingText: string; model: string }, attached: Partial<PedagogyScenario>): CaseDraw {
  return {
    scenario: { ...scenario, ...attached },
    opening: { text: written.openingText, model: written.model },
  };
}

// Each level opens in its own way: a whole case, an objection, a request or only the first message.
async function drawOpening(
  input: {
    actor: CurrentActor;
    sessionId: string;
    scenario: PedagogyScenario;
    persona: SimulationPersonaContext;
    seed: string;
    phase: ArenaPhase;
    journey: UserJourney;
    tenantConfig: Parameters<typeof levelThreeDraw>[0]["tenantConfig"];
    recentOpenings: string[];
    sale: SaleSkeleton | null;
    startedAt: string;
  },
  events: OpeningEvents,
  dependencies: SimulationOpeningDependencies,
): Promise<CaseDraw> {
  const { actor, sessionId, scenario, persona, sale, startedAt, ...material } = input;
  const { seed, phase, journey, tenantConfig, recentOpenings } = material;
  if (sale)
    return generateSaleOpeningDraw(
      actor,
      sessionId,
      scenario,
      persona,
      { skeleton: sale, market: tenantConfig.market, recentOpenings, seed, startedAt },
      dependencies,
    );
  if (scenario.levelId === 2)
    return generateLevelTwoOpeningDraw(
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
    );
  if (scenario.levelId === 3)
    return generateLevelThreeOpeningDraw(
      actor,
      sessionId,
      scenario,
      persona,
      levelThreeDraw(material),
      dependencies,
    );
  return {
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
}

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
): Promise<CaseDraw> {
  const written = await writtenOrReserve<Pick<Awaited<ReturnType<typeof generateLeadCase>>, "leadCase" | "openingText" | "model">>(
    () => dependencies.generateLeadCase({ ...draw, scenario, personaContext, sessionId }, { actor }),
    () => reserveLeadCase({ seed: sessionId, disc: personaContext.persona.disc, pain: draw.pain, market: draw.company.market, recentOpenings: draw.recentOpenings }),
  );
  return attachCase(scenario, written, { leadCase: written.leadCase });
}

// The objection rotates on its own salt, so it does not move in step with the pain.
function levelThreeDraw({ seed, phase, journey, tenantConfig, recentOpenings }: {
  seed: string; phase: ArenaPhase; journey: UserJourney; tenantConfig: Company & Pick<TenantConfig, "commonObjections"> & Partial<Pick<TenantConfig, "offerConditions">>; recentOpenings: string[];
}) {
  const objection = drawPainPoint({ journey: { ...journey, id: `${journey.id}:objection` }, painPoints: tenantConfig.commonObjections });
  const literal = !drawLeadMismatch({ seed, phase, journey, levelId: 3 });
  const drawn = drawConditions({ seed, journey, registered: tenantConfig.offerConditions ?? [], objection, literal });
  return {
    company: tenantConfig,
    pain: drawPainPoint({ journey, painPoints: tenantConfig.productPainPoints }),
    objection,
    literal: drawn?.literal ?? literal,
    price: drawOfferPrice({ seed, averageTicket: tenantConfig.averageTicket }),
    drawn,
    recentOpenings,
  };
}

async function generateLevelThreeOpeningDraw(
  actor: CurrentActor,
  sessionId: string,
  scenario: PedagogyScenario,
  personaContext: SimulationPersonaContext,
  draw: ReturnType<typeof levelThreeDraw>,
  dependencies: SimulationOpeningDependencies,
): Promise<CaseDraw> {
  const written = await writtenOrReserve<Pick<Awaited<ReturnType<typeof generateNegotiationCase>>, "negotiation" | "openingText" | "model">>(
    () => dependencies.generateNegotiationCase({ ...draw, scenario, personaContext, sessionId }, { actor }),
    () => reserveNegotiation({ seed: sessionId, disc: personaContext.persona.disc, objection: draw.objection, market: draw.company.market, price: draw.price, recentOpenings: draw.recentOpenings }),
  );
  return attachCase(scenario, written, { negotiation: written.negotiation });
}

// The facts are the same with or without the AI: it only gives them a voice. The objection waits on the scenario for the offer.
async function generateSaleOpeningDraw(
  actor: CurrentActor,
  sessionId: string,
  scenario: PedagogyScenario,
  personaContext: SimulationPersonaContext,
  { seed, startedAt, ...draw }: { skeleton: SaleSkeleton; market: string; recentOpenings: string[]; seed: string; startedAt: string },
  dependencies: SimulationOpeningDependencies,
): Promise<CaseDraw> {
  const { skeleton, market, recentOpenings } = draw;
  const { voice, model } = await writtenOrReserve<Pick<Awaited<ReturnType<typeof generateSaleVoice>>, "voice" | "model">>(
    () => dependencies.generateSaleVoice({ ...draw, scenario, personaContext, sessionId }, { actor }),
    () => ({ voice: reserveSaleVoice(skeleton, personaContext.persona.disc, market, recentOpenings), model: RESERVE_CASE_MODEL }),
  );
  const { sale, ...attached } = withVoice(skeleton, voice);
  // Only level five books the closer, from the day the attempt starts.
  const meeting = scenario.levelId === 5 ? { meeting: meetingSlots(seed, startedAt, personaContext.persona.disc) } : {};
  return attachCase(scenario, { openingText: voice.opening, model }, { ...attached, sale: sale && { ...sale, ...meeting } });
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
