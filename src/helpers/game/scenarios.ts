import type {
  GameLevelId,
  IcpCriteria,
  IcpSegment,
  TenantConfig,
  UserJourney,
} from "@/types/domain";
import type { ArenaPhase, AttemptView } from "@/types/simulation";
import type {
  IcpCriterionRef,
  IcpScenarioFacts,
  PedagogyScenario,
} from "@/types/pedagogy";
import { PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { LEAD_COMPANY_NAMES } from "@/constants/personas";
import {
  LEAD_OPENED_LEVELS,
  RECOVERY_WINS_REQUIRED,
  SIMULATION_WINS_TO_UNLOCK,
} from "@/constants/game";
import { pick, stableHash } from "./personas";
import { redFlagKind } from "./red-flags";

function failingCandidates(criteria: IcpCriteria): IcpCriterionRef[] {
  return [
    ...(criteria.segments.length === 1 ? ["segment" as const] : []),
    ...(criteria.size ? ["size" as const] : []),
    ...criteria.redFlags.flatMap((flag, index) =>
      isResaleFlag(flag) && !criteria.segments.includes("B2B")
        ? []
        : [`redFlag:${index}` as const],
    ),
  ];
}

function isResaleFlag(flag: string) {
  return redFlagKind(flag) === "resale";
}

export function buildIcpFacts(
  criteria: IcpCriteria,
  seed: string,
  mismatch: boolean,
): IcpScenarioFacts {
  const candidates = mismatch ? failingCandidates(criteria) : [];
  const failing = candidates.length
    ? pick(candidates, stableHash(`${seed}:icp-fail`))
    : null;
  const drawn = pick(criteria.segments, stableHash(`${seed}:segment`));
  const failingIndex = /^redFlag:(\d+)$/.exec(failing ?? "")?.[1];
  const failingFlag =
    failingIndex === undefined ? "" : criteria.redFlags[Number(failingIndex)];
  const segment =
    failing === "segment"
      ? criteria.segments[0] === "B2B"
        ? "B2C"
        : "B2B"
      : isResaleFlag(failingFlag)
        ? "B2B"
        : drawn;
  const minimum = criteria.size?.minimum;
  let size: number | null = null;
  if (minimum !== undefined) {
    size =
      failing === "size"
        ? Math.floor(minimum / 2)
        : 2 * minimum - (stableHash(`${seed}:size`) % minimum);
  }
  return { criteria, segment, size, failing };
}

function buildLevelOneScenarioParts(
  input: {
    seed: string;
    levelId: GameLevelId;
    tenantConfig: Pick<TenantConfig, "icpCriteria">;
  },
  mismatch: boolean,
) {
  const criteria = input.levelId === 1 ? input.tenantConfig.icpCriteria : null;
  if (!criteria) return { companyName: "Empresa do exercício", icp: undefined };
  return {
    companyName: pick(LEAD_COMPANY_NAMES, stableHash(`${input.seed}:company`)),
    icp: buildIcpFacts(criteria, input.seed, mismatch),
  };
}

// Level 1 alternates approvable and mismatched leads: in each deck of wins, the first half of the shuffled positions is mismatched.
export function drawLeadMismatch(input: {
  seed: string;
  phase: ArenaPhase;
  journey: Pick<
    UserJourney,
    "id" | "consecutiveSimulationWins" | "recoveryWinsNeeded"
  >;
  levelId?: GameLevelId;
}): boolean {
  if (input.phase === "boss") return stableHash(`${input.seed}:fit`) % 2 === 1;
  const { consecutiveSimulationWins, recoveryWinsNeeded } = input.journey;
  const levelId = input.levelId ?? 1;
  const id = levelId === 1 ? input.journey.id : `${input.journey.id}:${levelId}`;
  const mode = recoveryWinsNeeded > 0 ? "recovery" : "simulation";
  const deckSize =
    recoveryWinsNeeded > 0
      ? RECOVERY_WINS_REQUIRED
      : SIMULATION_WINS_TO_UNLOCK[levelId];
  const deck = Math.floor(consecutiveSimulationWins / deckSize);
  const position = consecutiveSimulationWins % deckSize;
  const mismatchedPositions = Array.from(
    { length: deckSize },
    (_, index) => index,
  )
    .sort(
      (left, right) =>
        stableHash(`${id}:${mode}:${deck}:${left}`) -
        stableHash(`${id}:${mode}:${deck}:${right}`),
    )
    .slice(0, deckSize / 2);
  return mismatchedPositions.includes(position);
}

// Level two: in each group of four wins, two leads ask for what they need and two ask for the wrong thing, in a drawn order.
export function drawRequestFits(input: {
  seed: string;
  phase: ArenaPhase;
  journey: Pick<UserJourney, "id" | "consecutiveSimulationWins" | "recoveryWinsNeeded">;
}): boolean {
  return !drawLeadMismatch({ ...input, levelId: 2 });
}

// Consecutive wins move the level two pain across the tenant pains, so each win asks about a different problem.
export function drawPainPoint(input: {
  journey: Pick<UserJourney, "id" | "consecutiveSimulationWins">;
  painPoints: string[];
}): string {
  const { journey, painPoints } = input;
  return painPoints[
    (stableHash(journey.id) + journey.consecutiveSimulationWins) %
      painPoints.length
  ];
}

export function drawIcpSegment(input: {
  seed: string;
  mismatch: boolean;
  tenantConfig: Pick<TenantConfig, "icpCriteria">;
}): IcpSegment | null {
  return (
    buildLevelOneScenarioParts({ ...input, levelId: 1 }, input.mismatch).icp
      ?.segment ?? null
  );
}

export function needsLeadOpening(
  attempt: Pick<AttemptView, "levelId" | "status" | "messages">,
): boolean {
  return (
    LEAD_OPENED_LEVELS.has(attempt.levelId) &&
    attempt.status === "active" &&
    attempt.messages.length === 0
  );
}

export function needsLevelOneIntroduction(
  attempt: Pick<AttemptView, "levelId" | "status" | "messages">,
): boolean {
  // Level three opens on the objection itself, with no introduction before it.
  return (
    LEAD_OPENED_LEVELS.has(attempt.levelId) &&
    attempt.levelId !== 3 &&
    attempt.status === "active" &&
    attempt.messages.length > 0 &&
    !attempt.messages.some((message) => message.role === "user")
  );
}

export function createPedagogyScenario(input: {
  seed: string;
  levelId: GameLevelId;
  phase: ArenaPhase;
  mismatch?: boolean;
  tenantConfig: Pick<
    TenantConfig,
    "market" | "productPainPoints" | "icpCriteria"
  >;
  contact: { name: string; role: string };
  // Level two lead: the segment is drawn by the caller; the case itself is written by the AI and stored on the scenario.
  qualifiedLead?: { segment: IcpSegment };
}): PedagogyScenario {
  const levelOne = buildLevelOneScenarioParts(input, input.mismatch ?? false);
  const qualified = input.qualifiedLead;
  return {
    id: `exercise-v2-${input.seed}`,
    ruleVersion: PEDAGOGY_RULE_VERSION,
    catalogVersion: 2,
    levelId: input.levelId,
    phase: input.phase,
    identity: {
      company: {
        id: `company-${input.seed}`,
        name: qualified
          ? pick(LEAD_COMPANY_NAMES, stableHash(`${input.seed}:company`))
          : levelOne.companyName,
      },
      contact: { name: input.contact.name, role: input.contact.role },
    },
    publicFactIds: ["company", "contact", "market", "opening-context"],
    context: {
      market: input.tenantConfig.market,
      offering: input.tenantConfig.productPainPoints.join("; "),
      ...(qualified
        ? {}
        : levelOne.icp && input.tenantConfig.productPainPoints.length
          ? {
              need: pick(
                input.tenantConfig.productPainPoints,
                stableHash(`${input.seed}:need`),
              ),
            }
          : {}),
    },
    segment: qualified?.segment ?? levelOne.icp?.segment ?? "B2B",
    ...(levelOne.icp ? { icp: levelOne.icp } : {}),
  };
}
