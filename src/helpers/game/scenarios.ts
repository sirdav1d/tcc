import type { GameLevelId, IcpCriteria, IcpSegment, TenantConfig } from "@/types/domain";
import type { ArenaPhase, AttemptView } from "@/types/simulation";
import type { IcpCriterionRef, IcpScenarioFacts, PedagogyScenario } from "@/types/pedagogy";
import { PEDAGOGY_FACT_REVEAL_RULES } from "@/constants/pedagogy";
import { PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { LEAD_COMPANY_NAMES } from "@/constants/personas";
import { pick, stableHash } from "./personas";

function failingCandidates(criteria: IcpCriteria): IcpCriterionRef[] {
  return [
    ...(criteria.segments.length === 1 ? ["segment" as const] : []),
    ...(criteria.size ? ["size" as const] : []),
    ...criteria.redFlags.flatMap((flag, index) => isResaleFlag(flag) && !criteria.segments.includes("B2B")
      ? [] : [`redFlag:${index}` as const]),
  ];
}

function isResaleFlag(flag: string) {
  const normalized = flag.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /revend|distribu|atacado/.test(normalized);
}

function buildIcpFacts(criteria: IcpCriteria, seed: string, boss: boolean): IcpScenarioFacts {
  const candidates = boss ? failingCandidates(criteria) : [];
  const failing = candidates.length ? pick(candidates, stableHash(`${seed}:icp-fail`)) : null;
  const drawn = pick(criteria.segments, stableHash(`${seed}:segment`));
  const failingIndex = /^redFlag:(\d+)$/.exec(failing ?? "")?.[1];
  const failingFlag = failingIndex === undefined ? "" : criteria.redFlags[Number(failingIndex)];
  const segment = failing === "segment" ? (criteria.segments[0] === "B2B" ? "B2C" : "B2B")
    : isResaleFlag(failingFlag) ? "B2B" : drawn;
  const minimum = criteria.size?.minimum;
  let size: number | null = null;
  if (minimum !== undefined) {
    size = failing === "size" ? Math.floor(minimum / 2) : 2 * minimum - (stableHash(`${seed}:size`) % minimum);
  }
  return { criteria, segment, size, failing };
}

function buildLevelOneScenarioParts(input: { seed: string; levelId: GameLevelId; tenantConfig: Pick<TenantConfig, "icpCriteria"> }, boss: boolean) {
  const criteria = input.levelId === 1 ? input.tenantConfig.icpCriteria : null;
  if (!criteria) return { companyName: "Empresa do exercício", icp: undefined };
  return { companyName: pick(LEAD_COMPANY_NAMES, stableHash(`${input.seed}:company`)), icp: buildIcpFacts(criteria, input.seed, boss) };
}

export function drawIcpSegment(input: { seed: string; phase: ArenaPhase; tenantConfig: Pick<TenantConfig, "icpCriteria"> }): IcpSegment | null {
  return buildLevelOneScenarioParts({ ...input, levelId: 1 }, input.phase === "boss").icp?.segment ?? null;
}

export function needsLeadOpening(attempt: Pick<AttemptView, "levelId" | "status" | "messages">): boolean {
  return attempt.levelId === 1 && attempt.status === "active" && attempt.messages.length === 0;
}

function scenarioVariant(input: { seed: string; levelId: GameLevelId }, boss: boolean) {
  const variant = Array.from(input.seed).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 2;
  return {
    segment: boss && variant === 0 ? "B2C" as const : "B2B" as const, teamSize: boss && variant === 1 ? 4 : 18,
    cause: variant === 0 ? "training" as const : "material" as const,
    ...bossStakes(boss, input.levelId === 5 || variant === 0),
  };
}

function bossStakes(boss: boolean, approved: boolean) {
  return { objection: boss ? "implementation" as const : "adoption" as const, risk: boss ? "legal" as const : "none" as const,
    budget: approved ? "approved" as const : "pending" as const };
}

export function createPedagogyScenario(input: {
  seed: string; levelId: GameLevelId; phase: ArenaPhase;
  tenantConfig: Pick<TenantConfig, "market" | "productPainPoints" | "icpCriteria">; createdAt: string;
  contact: { name: string; role: string };
}): PedagogyScenario {
  const boss = input.phase === "boss";
  const meeting = new Date(input.createdAt);
  meeting.setUTCDate(meeting.getUTCDate() + 2);
  meeting.setUTCHours(14, 0, 0, 0);
  const levelOne = buildLevelOneScenarioParts(input, boss);
  return { id: `exercise-v2-${input.seed}`, ruleVersion: PEDAGOGY_RULE_VERSION, catalogVersion: 2,
    levelId: input.levelId, phase: input.phase,
    identity: { company: { id: `company-${input.seed}`, name: levelOne.companyName }, contact: { name: input.contact.name, role: input.contact.role } },
    publicFactIds: ["company", "contact", "market", "opening-context"], revealRules: PEDAGOGY_FACT_REVEAL_RULES,
    context: { market: input.tenantConfig.market, offering: input.tenantConfig.productPainPoints.join("; "),
      ...(levelOne.icp && input.tenantConfig.productPainPoints.length ? { need: pick(input.tenantConfig.productPainPoints, stableHash(`${input.seed}:need`)) } : {}) },
    ...scenarioVariant(input, boss),
    meetingAt: meeting.toISOString(), meetingWindowEnd: new Date(meeting.getTime() + 3_600_000).toISOString(),
    ...(levelOne.icp ? { icp: levelOne.icp } : {}) };
}

export function scenarioOpening(scenario: PedagogyScenario): string {
  const openings: Record<GameLevelId, string> = {
    0: "Vamos revisar os fundamentos.",
    1: "Tenho interesse em conhecer a solução.",
    2: "Nosso onboarding leva 90 dias e isso está me preocupando.",
    3: scenario.objection === "adoption" ? "Tenho receio de ninguém usar a solução." : "O concorrente cobra menos; temo o custo de retrabalho na implantação.",
    4: "Cuido da escolha da solução. Estamos avaliando reduzir a rampagem da equipe.",
    5: "Já discutimos reduzir a rampagem de 90 para 60 dias. Vamos confirmar as condições para preparar o próximo passo.",
  };
  return `Sou ${scenario.identity.contact.name}, ${scenario.identity.contact.role}, da ${scenario.identity.company.name}. ${openings[scenario.levelId]} Contexto fictício de treino: ${scenario.context.market}.`;
}
export function riskReply(scenario: PedagogyScenario) {
  return scenario.risk === "legal" ? "Há revisão jurídica pendente; precisamos documentar o critério de sucesso." : "Não há impedimentos conhecidos neste exercício.";
}
