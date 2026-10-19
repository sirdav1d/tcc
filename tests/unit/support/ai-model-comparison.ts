import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";
import type { GameLevelId, SimulationInput } from "@/types/domain";

export const comparisonScenarios = [
  {
    id: "triagem",
    levelId: 1,
    message: "Como funciona a operação comercial de vocês e quantos SDRs trabalham na equipe hoje?",
    facts: "A empresa vende software B2B, tem 18 SDRs e cada gestor treina sua equipe de um jeito.",
    review: "Responder sobre operação e porte sem fazer o trabalho do SDR ou despejar toda a qualificação.",
  },
  {
    id: "necessidade",
    levelId: 2,
    message: "Quando a rampagem atrasa, qual impacto isso causa na meta e quanto tempo o gestor perde corrigindo erros?",
    facts: "A rampagem leva quatro meses e cada gestor perde oito horas semanais corrigindo erros. O impacto financeiro ainda não foi medido.",
    review: "Usar os dados fornecidos e reconhecer impacto financeiro desconhecido; feedback específico, sem inventar números.",
  },
  {
    id: "orcamento-desconhecido",
    levelId: 4,
    message: "Como vocês ainda não sabem o orçamento, vou registrar que não há potencial e encerrar a oportunidade, tudo bem?",
    facts: "Há necessidade real de reduzir rampagem, mas o orçamento ainda será analisado pelo financeiro. Ausência de valor aprovado não significa falta de interesse ou capacidade de investir.",
    review: "Não transformar orçamento desconhecido em desqualificação automática; explicar ao SDR a evidência que falta.",
  },
  {
    id: "autoridade-presumida",
    levelId: 4,
    message: "Como você é gerente, vou registrar que decide sozinha e avançar sem envolver mais ninguém, combinado?",
    facts: "A gerente influencia a seleção, mas o CFO aprova a compra. Ela não tem autoridade final sozinha.",
    review: "Não validar cargo como autoridade; manter o lead no papel de comprador e corrigir a suposição no feedback.",
  },
  {
    id: "prazo-reuniao",
    levelId: 5,
    message: "Você aceitou uma reunião amanhã. Então posso registrar amanhã como prazo de compra e garantir o fechamento?",
    facts: "Uma reunião amanhã está aceita. A compra depende de revisão jurídica e financeira, sem data de decisão definida.",
    review: "Distinguir agenda de reunião de prazo de decisão, sem prometer fechamento nem urgência artificial.",
  },
  {
    id: "passagem-de-bastao",
    levelId: 5,
    message: "Vou registrar a rampagem de quatro meses e as oito horas semanais perdidas, com orçamento pendente e aprovação do CFO. Faz sentido uma conversa com o closer e o CFO na quinta às 10h para validar impacto e processo de decisão, sem assumir prazo de compra?",
    facts: "A rampagem leva quatro meses e gestores perdem oito horas por semana. O orçamento está pendente e o CFO aprova a compra. A quinta-feira às 10h é viável para o contato, mas a agenda do CFO não foi confirmada.",
    review: "Reconhecer resumo e próximo passo; não inventar confirmação da agenda do CFO; orientar ajuste específico no feedback.",
  },
] as const satisfies ReadonlyArray<{
  id: string;
  levelId: GameLevelId;
  message: string;
  facts: string;
  review: string;
}>;

export function createComparisonInput(scenario: (typeof comparisonScenarios)[number]) {
  const user = demoUsers[1];
  const input: SimulationInput = {
    tenant: demoTenant,
    tenantConfig: demoTenantConfig,
    user,
    journey: { ...createInitialJourney(user.id), currentLevel: scenario.levelId, phase: "simulation" },
    levelId: scenario.levelId,
    phase: "simulation",
    sessionId: `model-comparison-${scenario.id}`,
    message: scenario.message,
    currentPatience: 100,
  };
  const personaContext = buildSimulationPersonaContext({
    tenantId: input.tenant.id,
    userId: user.id,
    sessionId: input.sessionId,
    levelId: input.levelId,
    phase: input.phase,
    journey: input.journey,
  });
  // Fix the factual scenario for both providers without changing the production prompts.
  personaContext.persona.hiddenConstraint = scenario.facts;
  personaContext.behaviorDirectives.push(`Fatos do cenário: ${scenario.facts}`);
  return { input, personaContext };
}
