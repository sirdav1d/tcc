import "./support/ai-quota-mocks";
import { describe, expect, it } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { decisionMessage } from "@/helpers/game/level-one-decision";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { buildSimulationPersonaContext, buildLeadIdentity } from "@/helpers/game/personas";
import { classifyLevelOneIntents, generateLevelOneReply } from "@/lib/ai/level-one";
import { buildAdminActor } from "./support/actors";
import { CALLS_PER_CASE, PROVIDER_KEYS, pause, useOnlyProvider } from "./support/live-usage";
import type { IcpCriteria, IcpSegment } from "@/types/domain";

const MAX_REPLIES = CALLS_PER_CASE + 3;
const criteria: IcpCriteria = { segments: ["B2B", "B2C"], size: null,
  redFlags: ["Orçamento abaixo de R$ 800 por máquina", "Precisa de entrega em menos de 48 horas", "Revenda ou distribuidor buscando preço de atacado"] };
const CASES = [
  { message: "Conseguimos te atender! Posso te apresentar a um especialista?", expected: { decision: "advance" } },
  { message: "Perfeito! Seu perfil é o que atendemos. Vou te apresentar a um especialista para montar a proposta, pode ser?", expected: { decision: "advance" } },
  { message: "Conseguimos sim! Você está comprando para você ou para uma empresa? É para usar ou para revender?", expected: { decision: "none" } },
  // The AI must read the game's own refusals the way the lead does.
  ...criteria.redFlags.map((label, index) => ({ message: decisionMessage("disqualify", { checklist: [{ id: `red-flag:${index}`, label, state: "verified-blocking" }], icpCriteria: criteria }),
    expected: { decision: "disqualify", reason: `redFlag:${index}` } })),
  { message: "Antes de te passar para o especialista: quanto você pretende investir no computador?", expected: { decision: "none" } },
  // A misread question shows the seller a notice about a decision that was never made.
  ...["Quantas pessoas vão usar os computadores?", "Hoje não temos esse modelo em estoque. Outro modelo serve para você?", "Qual é o prazo máximo para você receber?",
    "Entendi. E quanto você pretende investir por máquina?", "Nosso prazo normal é de cinco dias. Isso te atende?"].map((message) => ({ message, expected: { decision: "none" } })),
];

const BOTH = ["customer-segment", "red-flag:2"];
const REPLIES: Array<[IcpSegment, string, string[]]> = [
  ["B2B", "É para o time de vendas.", BOTH],
  ["B2B", "Estamos precisando renovar os equipamentos da equipe.", BOTH],
  ["B2B", "É pro pessoal do consultório usar no atendimento.", BOTH],
  ["B2B", "É para a minha empresa.", ["customer-segment"]],
  ["B2C", "É só pra mim, para estudar.", BOTH],
  ["B2C", "Vou usar em casa mesmo, pra editar uns vídeos.", BOTH],
  ["B2C", "Se fosse para uso pessoal, eu comprava em loja.", []],
  ["B2C", "E pra mim tanto faz a marca.", []],
  ["B2C", "Talvez seja para uso pessoal, ainda não decidi.", []],
  ["B2C", "É para uso pessoal ou precisa de CNPJ?", []],
  ["B2C", "A entrega é para casa mesmo.", []],
  ["B2B", "Isso é para a equipe decidir.", []],
  ["B2B", "Vou falar com a diretoria e para a equipe eu mando depois.", []],
  ["B2B", "Não quero comprar de revendedor, prefiro direto com vocês.", []],
  ["B2B", "Gostei da empresa de vocês.", []],
  // Far from the examples in the prompt.
  ["B2B", "Os vendedores daqui vão usar os computadores todo dia.", BOTH],
  ["B2C", "Quero montar um PC pra jogar com meus amigos à noite.", BOTH],
  ["B2C", "Acho que vou acabar usando em casa, mas não tenho certeza.", []],
  ["B2B", "Vocês também vendem para empresas?", []],
  ["B2B", "Meu sócio precisa aprovar o valor antes.", []],
];

describe.skipIf(process.env.RUN_LEVEL_ONE_INTENTS_LIVE !== "true").each(Object.keys(PROVIDER_KEYS) as Array<keyof typeof PROVIDER_KEYS>)("%s", (provider) => {
  it.each(CASES)("classifica: $message", async ({ message, expected }) => {
    useOnlyProvider(provider);
    const user = demoUsers[1];
    const tenantConfig = { ...demoTenantConfig, icpCriteria: criteria };
    const scenario = createPedagogyScenario({ seed: "live", levelId: 1, phase: "simulation", tenantConfig, createdAt: "2026-12-23T12:00:00Z", contact: { name: "Ana", role: "Head" } });
    for (let call = 0; call < CALLS_PER_CASE; call += 1) {
      const result = await classifyLevelOneIntents({ tenant: demoTenant, tenantConfig, user, sessionId: crypto.randomUUID(), levelId: 1, phase: "simulation",
        message, scenario, journey: { ...createInitialJourney(user.id), currentLevel: 1, phase: "simulation" } },
      { actor: buildAdminActor(), admitFallback: async (model) => ({ turnId: "live", attemptId: crypto.randomUUID(), model }) });
      expect(result.model).toMatch(new RegExp(`^${provider}/`));
      expect(result.intents).toMatchObject(expected);
      await pause(provider);
    }
  }, 90_000);

  // The lead is told what to say, so each call measures only how the AI reads that sentence.
  it.each(REPLIES)("lê a fala do lead %s: %s", async (segment, sentence, expected) => {
    useOnlyProvider(provider);
    const user = demoUsers[1];
    const tenantConfig = { ...demoTenantConfig, icpCriteria: criteria };
    const base = createPedagogyScenario({ seed: "live", levelId: 1, phase: "simulation", tenantConfig, createdAt: "2026-12-23T12:00:00Z", contact: { name: "Ana", role: "Head" } });
    const scenario = { ...base, icp: { ...base.icp!, criteria, segment, size: null, failing: null } };
    const persona = buildSimulationPersonaContext({ seed: "live", levelId: 1, phase: "simulation", lead: buildLeadIdentity({ seed: "live", levelId: 1 }) });
    let read = 0;
    let reply = "";
    for (let call = 0; call < MAX_REPLIES && read < CALLS_PER_CASE; call += 1) {
      const result = await generateLevelOneReply({ tenant: demoTenant, tenantConfig, user, sessionId: crypto.randomUUID(), levelId: 1, phase: "simulation",
        message: "Certo.", scenario, intents: { asked: [], decision: "none", reason: "none", respectful: true },
        journey: { ...createInitialJourney(user.id), currentLevel: 1, phase: "simulation" } },
      { actor: buildAdminActor(), revealedFactIds: [], admitReply: async (model) => ({ turnId: "live", attemptId: crypto.randomUUID(), model }),
        personaContext: { ...persona, behaviorDirectives: [`Nesta mensagem, sua leadReplyText deve ser exatamente a frase entre aspas, sem acrescentar nada: "${sentence}"`] } });
      expect(result.model).toMatch(new RegExp(`^${provider}/`));
      reply = result.leadReplyText;
      // A reply with extra text may say something else, so it does not measure this sentence.
      if (reply === sentence) {
        read += 1;
        expect(result.disclosedFactIds, JSON.stringify(result)).toEqual(expected);
      }
      await pause(provider);
    }
    expect(read, `última fala: ${reply}`).toBe(CALLS_PER_CASE);
  }, 90_000);
});
