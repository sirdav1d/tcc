import type { GameLevelId, TenantConfig } from "@/types/domain";
import type { ArenaPhase } from "@/types/simulation";
import type { PedagogyScenario } from "@/types/pedagogy";
import { PEDAGOGY_FACT_REVEAL_RULES } from "@/constants/pedagogy";
import { PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";

export function createPedagogyScenario(input: {
  seed: string; levelId: GameLevelId; phase: ArenaPhase;
  tenantConfig: Pick<TenantConfig, "market" | "productPainPoints">; createdAt: string;
  contact: { name: string; role: string };
}): PedagogyScenario {
  const variant = Array.from(input.seed).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 2;
  const boss = input.phase === "boss";
  const meeting = new Date(input.createdAt);
  meeting.setUTCDate(meeting.getUTCDate() + 2);
  meeting.setUTCHours(14, 0, 0, 0);
  return { id: `exercise-v2-${input.seed}`, ruleVersion: PEDAGOGY_RULE_VERSION, catalogVersion: 2,
    levelId: input.levelId, phase: input.phase,
    identity: { company: { id: `company-${input.seed}`, name: "Empresa do exercício" }, contact: { name: input.contact.name, role: input.contact.role } },
    publicFactIds: ["company", "contact", "market", "opening-context"], revealRules: PEDAGOGY_FACT_REVEAL_RULES,
    context: { market: input.tenantConfig.market, offering: input.tenantConfig.productPainPoints.join("; ") },
    segment: boss && variant === 0 ? "B2C" : "B2B", teamSize: boss && variant === 1 ? 4 : 18,
    cause: variant === 0 ? "training" : "material", objection: boss ? "implementation" : "adoption",
    budget: input.levelId === 5 || variant === 0 ? "approved" : "pending", risk: boss ? "legal" : "none",
    meetingAt: meeting.toISOString(), meetingWindowEnd: new Date(meeting.getTime() + 3_600_000).toISOString() };
}

export function scenarioOpening(scenario: PedagogyScenario): string {
  const openings: Record<GameLevelId, string> = {
    0: "Vamos revisar os fundamentos.",
    1: "Neste exercício fictício, o critério é atender empresas B2B com pelo menos 10 pessoas em vendas. Tenho interesse na solução; precisamos verificar nosso perfil.",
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
