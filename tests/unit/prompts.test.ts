import { describe, expect, it } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import {
  buildSimulationSystemPrompt,
  buildSimulationUserPrompt,
} from "@/helpers/ai/prompts";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";

describe("simulation prompts", () => {
  it("includes tenant, level, phase, persona and mood for regular simulations", () => {
    const user = demoUsers[1];
    const journey = { ...createInitialJourney(user.id), currentLevel: 2 as const, phase: "simulation" as const };
    const personaContext = buildSimulationPersonaContext({
      tenantId: demoTenant.id,
      userId: user.id,
      sessionId: "550e8400-e29b-41d4-a716-446655440000",
      levelId: 2,
      phase: "simulation",
      journey,
    });
    const prompt = buildSimulationSystemPrompt({
      tenantConfig: demoTenantConfig,
      levelId: 2,
      phase: "simulation",
      personaContext,
    });

    expect(prompt).toContain(demoTenantConfig.salesFramework);
    expect(prompt).toContain(demoTenantConfig.market);
    expect(prompt).toContain(String(demoTenantConfig.averageTicket));
    expect(prompt).toContain("segurança de dados");
    expect(prompt).toContain("Nível 2: Dor");
    expect(prompt).toContain("Rafael Campos");
    expect(prompt).toContain("Humor atual: analitico");
    expect(prompt).toContain(personaContext.attemptSeed);
    expect(prompt).not.toContain("Armadilha pedagógica");
  });

  it("sets clear pedagogical and safety instructions for live structured output", () => {
    const user = demoUsers[1];
    const journey = { ...createInitialJourney(user.id), currentLevel: 2 as const, phase: "simulation" as const };
    const personaContext = buildSimulationPersonaContext({
      tenantId: demoTenant.id,
      userId: user.id,
      sessionId: "550e8400-e29b-41d4-a716-446655440010",
      levelId: 2,
      phase: "simulation",
      journey,
    });
    const prompt = buildSimulationSystemPrompt({
      tenantConfig: demoTenantConfig,
      levelId: 2,
      phase: "simulation",
      personaContext,
    });

    expect(prompt).toContain("Use português brasileiro claro, direto e didático.");
    expect(prompt).toContain("Evite inglês e jargões desnecessários");
    expect(prompt).toContain("critérios secretos");
    expect(prompt).toContain("mantenha o comportamento de um lead desconfortável");
    expect(prompt).toContain("Você interpreta exclusivamente o comprador ou lead");
    expect(prompt).toContain("O nome da persona é o seu próprio nome");
    expect(prompt).toContain("leadReplyText contém somente a fala do comprador");
    expect(prompt).toContain("sem markdown, explicações externas ou campos extras");
    expect(prompt).toContain("feedback: avaliação didática em até duas frases curtas");
    expect(prompt).toContain("sem inglês desnecessário");
    expect(prompt).toContain("sem entregar o gabarito completo");
  });

  it("includes boss rules and anti-memorization variable only in boss phase", () => {
    const user = demoUsers[1];
    const journey = { ...createInitialJourney(user.id), currentLevel: 4 as const, phase: "boss" as const };
    const personaContext = buildSimulationPersonaContext({
      tenantId: demoTenant.id,
      userId: user.id,
      sessionId: "550e8400-e29b-41d4-a716-446655440001",
      levelId: 4,
      phase: "boss",
      journey,
    });
    const prompt = buildSimulationSystemPrompt({
      tenantConfig: demoTenantConfig,
      levelId: 4,
      phase: "boss",
      personaContext,
    });

    expect(prompt).toContain("Boss fight");
    expect(prompt).toContain("O Infiltrado");
    expect(prompt).toContain("Armadilha pedagógica");
    expect(prompt).toContain("Variável anti-memorização");
    expect(prompt).toContain(personaContext.bossContext?.antiMemorizationVariable);
    expect(prompt).toContain("CRM obrigatório nesta fase/nível: sim");
  });

  it("changes the boss attempt seed after anti-guess recovery state changes", () => {
    const user = demoUsers[1];
    const baseJourney = {
      ...createInitialJourney(user.id),
      currentLevel: 3 as const,
      phase: "boss" as const,
    };
    const firstAttempt = buildSimulationPersonaContext({
      tenantId: demoTenant.id,
      userId: user.id,
      sessionId: "550e8400-e29b-41d4-a716-446655440002",
      levelId: 3,
      phase: "boss",
      journey: baseJourney,
    });
    const recoveredJourney = {
      ...baseJourney,
      recoveryWinsNeeded: 0,
      consecutiveSimulationWins: 2,
      bossFightsUnlocked: { ...baseJourney.bossFightsUnlocked, 3: true },
    };
    const retry = buildSimulationPersonaContext({
      tenantId: demoTenant.id,
      userId: user.id,
      sessionId: "550e8400-e29b-41d4-a716-446655440002",
      levelId: 3,
      phase: "boss",
      journey: recoveredJourney,
    });

    expect(retry.attemptSeed).not.toBe(firstAttempt.attemptSeed);
  });

  it("keeps tenant prompt context isolated per tenant config", () => {
    const user = demoUsers[1];
    const journey = createInitialJourney(user.id);
    const personaContext = buildSimulationPersonaContext({
      tenantId: "tenant-a",
      userId: user.id,
      sessionId: "550e8400-e29b-41d4-a716-446655440003",
      levelId: 1,
      phase: "simulation",
      journey,
    });
    const prompt = buildSimulationSystemPrompt({
      tenantConfig: {
        ...demoTenantConfig,
        tenantId: "tenant-a",
        idealCustomerProfile: "Hospitais enterprise no Brasil",
      },
      levelId: 1,
      phase: "simulation",
      personaContext,
    });

    expect(prompt).toContain("Hospitais enterprise no Brasil");
    expect(prompt).not.toContain("Empresas B2B com times de 8 a 80 SDRs");
  });

  it("asks the model only for natural-language response and feedback", () => {
    const user = demoUsers[1];
    const journey = { ...createInitialJourney(user.id), currentLevel: 2 as const, phase: "boss" as const };
    const personaContext = buildSimulationPersonaContext({
      tenantId: demoTenant.id,
      userId: user.id,
      sessionId: "550e8400-e29b-41d4-a716-446655440099",
      levelId: 2,
      phase: "boss",
      journey,
    });
    const prompt = buildSimulationSystemPrompt({
      tenantConfig: demoTenantConfig,
      levelId: 2,
      phase: "boss",
      personaContext,
    });

    expect(prompt).toContain("leadReplyText, feedback.");
    expect(prompt).toContain("O servidor calcula paciência, técnica, derrota, conclusão e progressão.");
    expect(prompt).not.toContain("patienceDelta");
    expect(prompt).not.toContain("techniqueIdentified");
    expect(prompt).not.toContain("gameOver");
    expect(prompt).not.toContain("levelCompleted");
  });

  it("labels deterministic evaluation as immutable context for natural-language drafting", () => {
    const prompt = buildSimulationUserPrompt({
      message: "Qual impacto essa dor causa hoje?",
      deterministicEvaluation: {
        leadReplyText: "Resposta determinística.",
        patienceDelta: 12,
        currentPatience: 82,
        techniqueIdentified: "investigacao_de_dor",
        feedback: "Feedback determinístico.",
        gameOver: false,
        levelCompleted: true,
        bossUnlocked: true,
        recoveryWinsNeeded: 0,
        telemetryVerbs: ["completed-level"],
        promptInjectionDetected: false,
      },
    });

    expect(prompt).toContain("Estado imutável calculado pelo servidor");
    expect(prompt).toContain("somente para redigir leadReplyText e feedback");
    expect(prompt).toContain("Qual impacto essa dor causa hoje?");
    expect(prompt).toContain('"techniqueIdentified":"investigacao_de_dor"');
    expect(prompt).not.toContain("Resposta determinística.");
    expect(prompt).not.toContain("Feedback determinístico.");
  });
});
