import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import type { GameLevelId, SimulationInput } from "@/types/domain";
import type { ArenaPhase } from "@/types/simulation";
import type { LevelOneDecision, LevelOneIntents, LevelTwoIntents } from "@/types/pedagogy";
import { confirmedSummary, diagnosisCase, levelTwoIntents } from "./diagnosis";

const caseContact = { name: "Marcos Ito", role: "Head de vendas" };

export function buildLevelCase(
  levelId: GameLevelId,
  phase: ArenaPhase,
): SimulationInput {
  const user = demoUsers[1];
  return {
    tenant: demoTenant,
    tenantConfig: demoTenantConfig,
    user,
    journey: { ...createInitialJourney(user.id), currentLevel: levelId, phase },
    levelId,
    phase,
    sessionId: `case-${levelId}-${phase}`,
    sourceTurnId: "turn-1",
    scenario: {
      ...createPedagogyScenario({
        seed: "case-1",
        levelId,
        phase,
        mismatch: phase === "boss",
        tenantConfig: demoTenantConfig,
        createdAt: "2026-09-07T12:00:00Z",
        contact: caseContact,
      }),
      ...(levelId === 2 ? { diagnosis: diagnosisCase } : {}),
    },
    previousEvidence: [],
    message: "",
    crmState: {},
  };
}

export const levelScripts: Record<Exclude<GameLevelId, 0>, string[]> = {
  1: [
    "Vocês vendem para empresas ou pessoas físicas? Quantas pessoas atuam em vendas?",
    "Como vocês atendem empresas B2B e têm 18 vendedores, vamos aprofundar a descoberta.",
  ],
  2: [
    "O que está causando os travamentos do caixa?",
    "Que consequência esses travamentos trazem para a loja?",
    "Quantas vendas vocês perdem por semana com isso?",
    "Então o caixa trava porque os computadores são antigos e não rodam o sistema novo, forma fila e vocês perdem 12 vendas por semana, correto?",
  ],
  3: [
    "Entendo sua preocupação com a adoção.",
    "Além dessa preocupação, o que impede o avanço?",
    "Proponho um piloto com adesão dos gestores como critério de sucesso.",
  ],
  4: [
    "Qual orçamento está aprovado? Quem aprova o investimento e como funciona o processo de decisão? Qual necessidade vocês precisam resolver? Qual o prazo de decisão da compra? Há algum impedimento para a contratação?",
    "Registrei os fatos e as pendências no CRM.",
  ],
  5: [
    "Podemos confirmar o valor de reduzir a rampagem de 90 para 60 dias? Qual a razão do prazo de contratação? Quem aprova a compra e participará da reunião? Qual orçamento está aprovado? Há algum impedimento para a contratação? Qual é a janela disponível para a reunião?",
    "Podemos agendar uma reunião com o CFO e o closer em 2026-09-09T14:00:00.000Z?",
    "Registrei o handoff no CRM.",
  ],
};
export function levelCrm(levelId: GameLevelId) {
  const identity = buildLevelCase(levelId, "simulation").scenario!.identity;
  return {
    company: identity.company.name,
    contactName: identity.contact.name,
    pain: "Reduzir rampagem de 90 para 60 dias",
    budget: "R$ 20 mil aprovados",
    authority: `CFO aprova; ${identity.contact.name} influencia a escolha`,
    timing:
      levelId === 5 ? "Contratação em 45 dias" : "Decisão da compra em 60 dias",
    nextStep:
      "Reunião com CFO e closer; validar critério de sucesso: rampagem de 90 para 60 dias",
    scheduledAt: "2026-09-09T14:00:00.000Z",
    notes: "Sem impedimentos conhecidos",
  };
}

// Level 1 is judged from classified intents; each scripted message carries the intents the classifier would return for it.
const levelOneScriptIntents = new Map<string, LevelOneIntents>([
  [
    levelScripts[1][0],
    {
      asked: ["segment", "size"],
      decision: "none",
      reason: "none",
      respectful: true,
    },
  ],
  [
    levelScripts[1][1],
    { asked: [], decision: "none", reason: "none", respectful: true },
  ],
]);
export function scriptIntents(
  levelId: GameLevelId,
  message: string,
): LevelOneIntents | undefined {
  return levelId === 1 ? levelOneScriptIntents.get(message) : undefined;
}

// The last Level 1 step is the button, not a message.
export function scriptDecision(levelId: GameLevelId, message: string): LevelOneDecision | undefined {
  return levelId === 1 && message === levelScripts[1][1] ? "qualify" : undefined;
}

// Level 2 is judged from classified intents too; each scripted message carries the intents and the facts the lead told in reply.
const levelTwoScriptTurns = new Map<string, { diagnosisIntents: LevelTwoIntents; disclosedFactIds: string[] }>([
  [levelScripts[2][0], { diagnosisIntents: levelTwoIntents({ asked: ["cause"] }), disclosedFactIds: ["pain-cause"] }],
  [levelScripts[2][1], { diagnosisIntents: levelTwoIntents({ asked: ["consequence"] }), disclosedFactIds: ["pain-consequence"] }],
  [levelScripts[2][2], { diagnosisIntents: levelTwoIntents({ asked: ["impact"] }), disclosedFactIds: ["pain-impact"] }],
  [levelScripts[2][3], { diagnosisIntents: levelTwoIntents({ summary: confirmedSummary }), disclosedFactIds: [] }],
]);
export function scriptDiagnosis(levelId: GameLevelId, message: string): { diagnosisIntents?: LevelTwoIntents; disclosedFactIds: string[] } {
  return (levelId === 2 ? levelTwoScriptTurns.get(message) : undefined) ?? { disclosedFactIds: [] };
}
