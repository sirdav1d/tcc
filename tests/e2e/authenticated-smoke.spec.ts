import { expect, test, type Download, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import WebSocket from "ws";
import {
  scheduleCloserFromUi,
  sendSimulationMessageFromUi,
  signInAsLocalAdmin,
} from "./support/authenticated";
import { listTelemetryStatements } from "./support/supabase";

type EnvMap = Record<string, string>;

const env = readEnvFile();
const localAdminCredentials = {
  email: requiredEnv("LOCAL_TEST_ADMIN_EMAIL"),
  password: requiredEnv("LOCAL_TEST_ADMIN_PASSWORD"),
};

test.describe.serial("Authenticated Supabase smoke", () => {
  test("allows authenticated access to the private application", async ({ page }) => {
    await resetUserJourney();
    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Learning analytics" })).toBeVisible();
    await page.goto("/sdr");
    await expect(page.getByRole("dialog", { name: "Boas-vindas ao treino SDR" })).toBeVisible();
  });

  test("persists tenant configuration and audit history for an authenticated admin", async ({
    page,
  }) => {
    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/dashboard/configuracao");

    await expect(page.getByRole("heading", { name: "Configuração comercial" })).toBeVisible();
    await expect(page.getByText("Onboarding expresso")).toBeVisible();
    await expect(page.getByText("Contexto comercial do tenant")).toBeVisible();

    const marker = `Framework consultivo TCC ${Date.now()}`;
    await page.getByLabel("Framework de vendas").fill(marker);
    await page.getByLabel("ICP").fill("Empresas B2B de software com SDRs em rampagem.");
    await page.getByLabel("Dores do produto").fill("Rampagem lenta\nBaixa qualidade de discovery");
    await page.getByLabel("Objeções comuns").fill("Sem budget\nJá treinamos internamente");
    await page.getByLabel("Ticket médio").fill("9900");
    await page.getByLabel("Mercado").fill("SaaS B2B");
    await page.getByLabel("Critérios de decisão").fill("ROI\nTempo de rampagem");
    await page.getByRole("button", { name: /^Salvar$/ }).click();
    await expect(page.getByText("Configuração salva")).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Framework de vendas")).toHaveValue(marker);
    await expect(page.getByText("Histórico de configuração")).toBeVisible();

    const config = await readTenantConfig();
    expect(config.sales_framework).toBe(marker);
    expect(Number(config.average_ticket)).toBe(9900);

    const auditCount = await countRows("tenant_config_audit");
    expect(auditCount).toBeGreaterThan(0);
    await expect(page.getByText("previous_config")).toHaveCount(0);
    await expect(page.getByText("next_config")).toHaveCount(0);
  });

  test("generates and persists tenant config from onboarding natural language", async ({
    page,
  }) => {
    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/dashboard/configuracao");

    await expect(page.getByText("Onboarding expresso")).toBeVisible();
    await page
      .getByPlaceholder(
        "Descreva o que a empresa vende, para quem vende, ticket médio, objeções e processo comercial."
      )
      .fill(
        "Vendemos um SaaS B2B de treinamento comercial para empresas com SDRs em rampagem. Usamos SPIN Selling, ticket médio 42000, dores de rampagem lenta e baixa padronização. Objeções comuns incluem falta de budget e treinamento interno."
      );
    await page.getByRole("button", { name: /Gerar e salvar configuração/ }).click();
    await expect(page.getByText("Configuração extraída e salva no tenant")).toBeVisible();
    await expect(page.getByLabel("Framework de vendas")).toHaveValue("SPIN Selling");
    await expect(page.getByLabel("Mercado")).toHaveValue("SaaS B2B");
    await expect(page.getByLabel("Ticket médio")).toHaveValue("42000");

    const config = await readTenantConfig();
    expect(config.sales_framework).toBe("SPIN Selling");
    expect(config.market).toBe("SaaS B2B");
    expect(Number(config.average_ticket)).toBe(42000);
  });

  test("records TAM response for the authenticated tenant", async ({ page }) => {
    await signInAsLocalAdmin(page, localAdminCredentials);

    const before = await countRows("tam_responses");
    await page.goto("/validacao-tam");
    await expect(page.getByRole("heading", { name: "Questionário TAM" })).toBeVisible();

    await chooseLikert(page, "A plataforma melhora minha capacidade de treinar vendas.", "5");
    await chooseLikert(page, "A plataforma é fácil de usar durante as simulações.", "4");
    await chooseLikert(
      page,
      "Eu usaria a plataforma como parte recorrente do treinamento.",
      "5"
    );
    await page.getByLabel("Comentários").fill("Smoke autenticado TAM");
    await page.getByRole("button", { name: /Enviar resposta TAM/ }).click();
    await expect(page.getByText("Resposta registrada para validação do TCC.")).toBeVisible();

    const after = await countRows("tam_responses");
    expect(after).toBe(before + 1);
  });

  test("completes authenticated level zero without calling AI", async ({ page }) => {
    await resetUserJourney();
    const aiUsageBefore = await countRows("ai_usage");
    const completedLevelZeroBefore = await countTelemetryVerb("completed-level-zero");

    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/sdr");
    await expect(page.getByText("Arena de treino SDR")).toHaveCount(0);
    await expect(page.getByText("Lead virtual")).toHaveCount(0);
    await expect(page.getByText("CRM simulado")).toHaveCount(0);
    await expect(
      page.getByRole("dialog", { name: "Boas-vindas ao treino SDR" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Avançar" }).click();
    const discIntroDialog = page.getByRole("dialog", { name: "Leia o jeito do lead" });
    await expect(discIntroDialog).toBeVisible();
    await discIntroDialog.getByRole("button", { name: "Voltar" }).click();
    await expect(
      page.getByRole("dialog", { name: "Boas-vindas ao treino SDR" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Avançar" }).click();
    await expect(discIntroDialog).toBeVisible();
    await page.getByRole("button", { name: "Ver perfis DiSC" }).click();

    const discDialog = page.getByRole("dialog", {
      name: "Quatro perfis para orientar sua abordagem",
    });
    const discDCard = discDialog.getByRole("button", { name: "DiSC D" });
    await discDCard.click();
    await expect(discDCard).toHaveAttribute("aria-pressed", "true");
    await discDCard.click();
    await expect(discDCard).toHaveAttribute("aria-pressed", "false");
    await discDCard.click();
    for (const profile of ["DiSC I", "DiSC S", "DiSC C"]) {
      await discDialog.getByRole("button", { name: profile }).click();
    }
    await discDialog.getByRole("button", { name: "Continuar para o CRM" }).click();
    await expect(
      page.getByRole("dialog", { name: "CRM é memória da conversa" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Ver formulário de lead" }).click();
    const leadFormDialog = page.getByRole("dialog", {
      name: "Cadastro simples de lead",
    });
    await expect(leadFormDialog).toBeVisible();
    await leadFormDialog.getByLabel("Empresa").fill("Acme B2B");
    await leadFormDialog.getByLabel("Nome do lead").fill("Marina Alves");
    await leadFormDialog.getByLabel("Cargo ou função").fill("Gerente comercial");
    await leadFormDialog.getByLabel("Dor principal").fill("Rampagem lenta de SDRs");
    await leadFormDialog
      .getByLabel("Próximo passo combinado")
      .fill("Reunião com closer na terça-feira");
    await leadFormDialog
      .getByRole("button", { name: "Continuar para metodologia" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "A Metodologia de vendas" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Ver mais" }).click();
    const methodologyDialog = page.getByRole("dialog", {
      name: "Aplicações do método",
    });
    await expect(methodologyDialog).toBeVisible();
    const methodologyCards = methodologyDialog.getByTestId("methodology-flip-card");
    await expect(methodologyCards).toHaveCount(6);
    for (const index of [0, 1, 2, 3, 4, 5]) {
      await methodologyCards.nth(index).click();
    }
    await methodologyDialog.getByRole("button", { name: "Concluir" }).click();
    await expect(
      page.getByRole("dialog", { name: "Obrigado por concluir o Nível 0" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Seguir para o Nível 1" }).click();
    await expect(page.getByRole("heading", { name: "Nível 1: Triagem" })).toBeVisible();
    await expect(page.getByText("Arena de treino SDR")).toBeVisible();
    await expect(page.getByText("Lead virtual", { exact: true })).toBeVisible();
    await expect(page.getByText("CRM simulado")).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Briefing do nível" })
    ).toBeVisible();
    await expect(
      page.getByRole("option", { name: "Nível 0: Fundamentos" })
    ).toHaveCount(0);

    const journey = await readUserJourney();
    expect(journey.current_level).toBeGreaterThanOrEqual(1);
    expect(journey.completed_levels).toContain(0);
    expect(await countTelemetryVerb("completed-level-zero")).toBe(completedLevelZeroBefore + 1);
    expect(await countRows("ai_usage")).toBe(aiUsageBefore);
  });

  test("switches levels into a fresh briefing and shows CRM only when required", async ({
    page,
  }) => {
    await setUserJourneyState({ currentLevel: 1, phase: "simulation" });
    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/sdr");

    await expect(page.getByText("CRM simulado")).toHaveCount(0);
    await page.getByRole("combobox", { name: "Nível", exact: true }).selectOption("4");
    await expect(page.getByRole("heading", { name: "Nível 4: O Labirinto" })).toBeVisible();
    await expect(page.getByLabel("Fase")).toHaveValue("briefing");
    await expect(page.getByText("CRM simulado")).toBeVisible();
    await expect(page.getByRole("region", { name: "Briefing do nível" })).toBeVisible();

    await page.getByRole("combobox", { name: "Nível", exact: true }).selectOption("2");
    await expect(page.getByRole("heading", { name: "Nível 2: Dor" })).toBeVisible();
    await expect(page.getByLabel("Fase")).toHaveValue("briefing");
    await expect(page.getByText("CRM simulado")).toHaveCount(0);
    await expect(page.getByText(/A rampagem passa de três meses/)).toBeVisible();
  });

  test("records level 4 CRM telemetry without raw CRM values in xAPI", async ({ page }) => {
    await setUserJourneyState({ currentLevel: 4, phase: "simulation" });

    const rawAuthority = `Diretora financeira smoke ${Date.now()}`;
    const telemetryBefore = await countTelemetryVerb("filled-crm-field");

    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/sdr");
    await expect(page.getByRole("heading", { name: "Nível 4: O Labirinto" })).toBeVisible();
    await expect(page.getByText("CRM simulado")).toBeVisible();

    await page.getByRole("button", { name: "Reiniciar sessão" }).click();
    await page.getByLabel("Autoridade").fill(rawAuthority);
    await page.getByLabel("Autoridade").blur();

    await expect
      .poll(async () => countTelemetryVerb("filled-crm-field"), {
        message: "CRM authority telemetry should be persisted",
      })
      .toBe(telemetryBefore + 1);
    const telemetryRecord = await latestCrmTelemetry("authority");

    expect(telemetryRecord).not.toBeNull();
    if (!telemetryRecord) {
      throw new Error("CRM authority telemetry was not found after polling.");
    }

    expect(JSON.stringify(telemetryRecord.statement)).not.toContain(rawAuthority);
    expect(telemetryRecord.statement.verb.id).toBe("filled-crm-field");
    expect(telemetryRecord.statement.result.extensions).toEqual(
      expect.objectContaining({
        field: "authority",
        required: true,
        completed: true,
        valueLength: rawAuthority.length,
        rawValueStoredInTelemetry: false,
      })
    );

    const session = await readSimulationSession(telemetryRecord.sessionId);
    expect(session.level_id).toBe(4);
    expect(session.phase).toBe("simulation");
    expect(session.crm_state.authority).toBe(rawAuthority);
  });

  test("records level 5 closer scheduling without raw scheduled time in xAPI", async ({
    page,
  }) => {
    await setUserJourneyState({
      currentLevel: 5,
      phase: "simulation",
      bossFightsUnlocked: {
        0: false,
        1: true,
        2: true,
        3: true,
        4: true,
        5: true,
      },
      completedLevels: [0, 1, 2, 3, 4],
    });

    const scheduledAt = "2026-07-10T14:30";
    const scheduledBefore = await countTelemetryVerb("scheduled-closer-meeting");

    await signInAsLocalAdmin(page, localAdminCredentials);
    await scheduleCloserFromUi(page, scheduledAt);
    await expect(page.getByRole("heading", { name: "Nível 5: O Fechamento" })).toBeVisible();
    await expect(page.getByText("Nível 5 exige agenda com closer")).toBeVisible();

    await expect
      .poll(async () => countTelemetryVerb("scheduled-closer-meeting"), {
        message: "N5 closer scheduling telemetry should be persisted",
      })
      .toBe(scheduledBefore + 1);
    const telemetryRecord = await latestCrmTelemetry(
      "scheduledAt",
      "scheduled-closer-meeting"
    );

    expect(telemetryRecord).not.toBeNull();
    if (!telemetryRecord) {
      throw new Error("N5 scheduling telemetry was not found after polling.");
    }

    expect(JSON.stringify(telemetryRecord.statement)).not.toContain(scheduledAt);
    expect(telemetryRecord.statement.verb.id).toBe("scheduled-closer-meeting");
    expect(telemetryRecord.statement.result.extensions).toEqual(
      expect.objectContaining({
        field: "scheduledAt",
        required: true,
        completed: true,
        valueLength: scheduledAt.length,
        rawValueStoredInTelemetry: false,
      })
    );

    const session = await readSimulationSession(telemetryRecord.sessionId);
    expect(session.level_id).toBe(5);
    expect(session.phase).toBe("simulation");
    expect(session.crm_state.scheduledAt).toBe(scheduledAt);
  });

  test("completes the level 5 boss without locking the final journey", async ({
    page,
  }) => {
    await setUserJourneyState({
      currentLevel: 5,
      phase: "boss",
      bossFightsUnlocked: {
        0: false,
        1: true,
        2: true,
        3: true,
        4: true,
        5: true,
      },
      completedLevels: [0, 1, 2, 3, 4],
    });
    const completedBossBefore = await countTelemetryVerbPhase("completed-level", "boss");

    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/sdr");
    await page.getByLabel("Autoridade", { exact: true }).fill("Diretor comercial");
    await page.getByLabel("Dor", { exact: true }).fill("Rampagem lenta de novos SDRs");
    await page.getByLabel("Timing", { exact: true }).fill("Antes da próxima contratação");
    await page
      .getByLabel("Próximo passo", { exact: true })
      .fill("Reunião de validação com o closer");
    await page.getByLabel("Agenda com closer", { exact: true }).fill("2026-08-20T14:30");
    const finalBoss = await sendSimulationMessageFromUi(
      page,
      "Vamos agendar uma reunião com o closer para confirmar impacto, decisor, prazo, risco e próximo passo?"
    );

    expect(finalBoss.evaluation.modelUsed).toBe("deterministic-fallback");
    expect(finalBoss.evaluation.levelCompleted).toBe(true);
    expect(finalBoss.journey.currentLevel).toBe(5);
    expect(finalBoss.journey.phase).toBe("briefing");
    expect(finalBoss.journey.completedLevels).toContain(5);
    expect(finalBoss.journey.bossFightsUnlocked[5]).toBe(true);
    expect(await countTelemetryVerbPhase("completed-level", "boss")).toBe(
      completedBossBefore + 1
    );

    const persistedJourney = await readUserJourneyState();
    expect(persistedJourney.current_level).toBe(5);
    expect(persistedJourney.phase).toBe("briefing");
    expect(persistedJourney.completed_levels).toContain(5);
    expect(persistedJourney.boss_fights_unlocked["5"]).toBe(true);
  });

  test("enforces boss anti-chute recovery loop with deterministic SSE", async ({ page }) => {
    await setUserJourneyState({
      currentLevel: 2,
      phase: "boss",
      bossFightsUnlocked: {
        0: false,
        1: true,
        2: true,
        3: false,
        4: false,
        5: false,
      },
      completedLevels: [0, 1],
    });
    const lostBossBefore = await countTelemetryVerbPhase("lost-simulation", "boss");

    await signInAsLocalAdmin(page, localAdminCredentials);

    await page.goto("/sdr");
    const loss = await sendSimulationMessageFromUi(page, "legal, quer comprar?");

    expect(loss.evaluation.modelUsed).toBe("deterministic-fallback");
    expect(loss.evaluation.gameOver).toBe(true);
    expect(loss.journey.phase).toBe("simulation");
    expect(loss.journey.recoveryWinsNeeded).toBe(2);
    expect(loss.journey.consecutiveSimulationWins).toBe(0);
    expect(loss.journey.bossFightsUnlocked[2]).toBe(false);

    const journeyAfterLoss = await readUserJourneyState();
    expect(journeyAfterLoss.phase).toBe("simulation");
    expect(journeyAfterLoss.recovery_wins_needed).toBe(2);
    expect(journeyAfterLoss.consecutive_simulation_wins).toBe(0);
    expect(journeyAfterLoss.boss_fights_unlocked["2"]).toBe(false);

    expect(await countTelemetryVerbPhase("lost-simulation", "boss")).toBe(lostBossBefore + 1);

    await page.goto("/sdr");
    await expect(page.getByRole("heading", { name: "Nível 2: Dor" })).toBeVisible();
    await page.getByLabel("Fase").selectOption("boss");
    await expect(page.getByText("Boss fight bloqueada pela jornada atual.")).toBeVisible();

    const recoveryMessage =
      "Qual impacto essa dor causa hoje no processo e no orcamento? Quem e o decisor e qual prazo para resolver?";
    const firstRecovery = await sendSimulationMessageFromUi(page, recoveryMessage);
    expect(firstRecovery.evaluation.modelUsed).toBe("deterministic-fallback");
    expect(firstRecovery.evaluation.gameOver).toBe(false);
    expect(firstRecovery.journey.recoveryWinsNeeded).toBe(1);
    expect(firstRecovery.journey.consecutiveSimulationWins).toBe(1);
    expect(firstRecovery.journey.bossFightsUnlocked[2]).toBe(false);

    const secondRecovery = await sendSimulationMessageFromUi(page, recoveryMessage);
    expect(secondRecovery.evaluation.modelUsed).toBe("deterministic-fallback");
    expect(secondRecovery.evaluation.gameOver).toBe(false);
    expect(secondRecovery.journey.recoveryWinsNeeded).toBe(0);
    expect(secondRecovery.journey.consecutiveSimulationWins).toBe(2);
    expect(secondRecovery.journey.bossFightsUnlocked[2]).toBe(true);

    await page.goto("/sdr");
    await page.getByLabel("Fase").selectOption("boss");
    await expect(page.getByText("Fase atualizada para Boss fight.")).toBeVisible();

    const finalJourney = await readUserJourneyState();
    expect(finalJourney.phase).toBe("boss");
    expect(finalJourney.recovery_wins_needed).toBe(0);
    expect(finalJourney.boss_fights_unlocked["2"]).toBe(true);
  });

  test("exports academic evidence JSON and CSV from real tenant data", async ({ page }) => {
    await setUserJourneyState({
      currentLevel: 5,
      phase: "simulation",
      bossFightsUnlocked: {
        0: false,
        1: true,
        2: true,
        3: true,
        4: true,
        5: true,
      },
      completedLevels: [0, 1, 2, 3, 4],
    });

    await signInAsLocalAdmin(page, localAdminCredentials);

    const scheduledAt = "2026-07-11T15:45";
    const scheduledBefore = await countTelemetryVerb("scheduled-closer-meeting");
    await scheduleCloserFromUi(page, scheduledAt);
    await expect.poll(async () => countTelemetryVerb("scheduled-closer-meeting")).toBe(
      scheduledBefore + 1
    );

    const simulation = await sendSimulationMessageFromUi(
      page,
      "Vamos agendar uma reunião com o closer para revisar impacto, decisor, prazo e próximo passo?"
    );
    expect(simulation.evaluation.modelUsed).toBe("deterministic-fallback");

    await page.goto("/validacao-tam");
    await chooseLikert(page, "A plataforma melhora minha capacidade de treinar vendas.", "5");
    await chooseLikert(page, "A plataforma é fácil de usar durante as simulações.", "5");
    await chooseLikert(
      page,
      "Eu usaria a plataforma como parte recorrente do treinamento.",
      "5"
    );
    await page.getByLabel("Comentários").fill("Amostra export academico autenticado");
    await page.getByRole("button", { name: /Enviar resposta TAM/ }).click();
    await expect(page.getByText("Resposta registrada para validação do TCC.")).toBeVisible();

    await page.goto("/dashboard?period=7d");
    await page.getByRole("link", { name: "JSON" }).click();
    const jsonPayload = JSON.parse((await page.locator("body").textContent()) ?? "{}") as {
      demoMode: boolean;
      evidence: {
        aiUsage: Array<{ model: string }>;
        sessions: Array<{ levelId: number; phase: string }>;
        tamResponses: Array<{ perceivedUsefulness: number }>;
        telemetry: Array<{
          xapiStatement: {
            verb?: { id?: string };
            result?: { extensions?: Record<string, unknown> };
          };
        }>;
      };
    };

    expect(jsonPayload.demoMode).toBe(false);
    expect(jsonPayload.evidence.telemetry.some(
      (row) => row.xapiStatement.verb?.id === "scheduled-closer-meeting"
    )).toBe(true);
    expect(jsonPayload.evidence.aiUsage.some(
      (row) => row.model === "deterministic-fallback"
    )).toBe(true);
    expect(jsonPayload.evidence.sessions.some(
      (row) => row.levelId === 5 && row.phase === "simulation"
    )).toBe(true);
    expect(jsonPayload.evidence.tamResponses.length).toBeGreaterThan(0);
    expect(JSON.stringify(jsonPayload.evidence)).not.toContain(scheduledAt);

    await page.goto("/dashboard?period=7d");
    const csv = await downloadText(
      page,
      page.getByRole("link", { name: "CSV" })
    );

    expect(csv).toContain("source_type,tenant_id,user_id");
    expect(csv).toContain("telemetry_xapi");
    expect(csv).toContain("simulation_session");
    expect(csv).toContain("user_journey");
    expect(csv).toContain("tam_response");
    expect(csv).toContain("ai_usage");
    expect(csv).toContain("scheduled-closer-meeting");
    expect(csv).not.toContain(scheduledAt);
  });
});

async function chooseLikert(page: Page, question: string, value: string) {
  await page
    .locator("fieldset")
    .filter({ hasText: question })
    .getByText(value, { exact: true })
    .click();
}

async function resetUserJourney() {
  const { tenantId, userId } = await getTestProfile();

  const { error } = await adminClient()
    .from("user_journey")
    .delete()
    .eq("tenant_id", tenantId)
    .eq("user_id", userId);

  if (error) throw error;
}

async function setUserJourneyState(input: {
  bossFightsUnlocked?: Record<number, boolean>;
  completedLevels?: number[];
  consecutiveSimulationWins?: number;
  currentLevel: number;
  phase: string;
  recoveryWinsNeeded?: number;
}) {
  const { tenantId, userId } = await getTestProfile();
  const { error } = await adminClient()
    .from("user_journey")
    .upsert(
      {
        tenant_id: tenantId,
        user_id: userId,
        current_level: input.currentLevel,
        phase: input.phase,
        boss_fights_unlocked: input.bossFightsUnlocked ?? {
          0: false,
          1: true,
          2: true,
          3: true,
          4: true,
          5: false,
        },
        recovery_wins_needed: input.recoveryWinsNeeded ?? 0,
        consecutive_simulation_wins: input.consecutiveSimulationWins ?? 0,
        completed_levels: input.completedLevels ?? [0, 1, 2, 3],
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id,user_id" }
    );

  if (error) throw error;
}

async function readUserJourney() {
  const { tenantId, userId } = await getTestProfile();
  const { data, error } = await adminClient()
    .from("user_journey")
    .select("current_level, completed_levels")
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .single<{ current_level: number; completed_levels: number[] }>();

  if (error) throw error;
  return data;
}

async function readUserJourneyState() {
  const { tenantId, userId } = await getTestProfile();
  const { data, error } = await adminClient()
    .from("user_journey")
    .select(
      "current_level, phase, boss_fights_unlocked, recovery_wins_needed, consecutive_simulation_wins, completed_levels"
    )
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .single<{
      current_level: number;
      phase: string;
      boss_fights_unlocked: Record<string, boolean>;
      recovery_wins_needed: number;
      consecutive_simulation_wins: number;
      completed_levels: number[];
    }>();

  if (error) throw error;
  return data;
}

async function readTenantConfig() {
  const { tenantId } = await getTestProfile();
  const { data, error } = await adminClient()
    .from("tenant_config")
    .select("sales_framework, average_ticket, market")
    .eq("tenant_id", tenantId)
    .single<{ sales_framework: string; average_ticket: string; market: string }>();

  if (error) throw error;
  return data;
}

async function countRows(table: "tenant_config_audit" | "tam_responses" | "ai_usage") {
  const { tenantId } = await getTestProfile();
  const { count, error } = await adminClient()
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId);

  if (error) throw error;
  return count ?? 0;
}

async function countTelemetryVerb(verbId: string) {
  const rows = await listTelemetryStatements(adminClient(), await getTestProfile());
  return rows.filter((row) => row.xapi_statement?.verb?.id === verbId).length;
}

async function countTelemetryVerbPhase(verbId: string, phase: string) {
  const rows = await listTelemetryStatements(adminClient(), await getTestProfile());
  return rows.filter(
    (row) =>
      row.xapi_statement?.verb?.id === verbId &&
      row.xapi_statement?.context?.extensions?.phase === phase
  ).length;
}

async function latestCrmTelemetry(field: string, verbId = "filled-crm-field") {
  const { tenantId, userId } = await getTestProfile();
  const { data, error } = await adminClient()
    .from("telemetry_xapi")
    .select("session_id, xapi_statement")
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) throw error;

  const match = (data ?? []).find(
    (row) =>
      row.xapi_statement?.verb?.id === verbId &&
      row.xapi_statement?.result?.extensions?.field === field
  );

  return match
    ? {
        sessionId: match.session_id as string,
        statement: match.xapi_statement as {
          verb: { id: string };
          result: { extensions: Record<string, unknown> };
        },
      }
    : null;
}

async function readSimulationSession(sessionId: string) {
  const { tenantId, userId } = await getTestProfile();
  const { data, error } = await adminClient()
    .from("simulation_sessions")
    .select("level_id, phase, status, crm_state")
    .eq("id", sessionId)
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .single<{
      level_id: number;
      phase: string;
      status: string;
      crm_state: Record<string, string>;
    }>();

  if (error) throw error;
  return data;
}

async function downloadText(page: Page, link: ReturnType<Page["getByRole"]>) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    link.click(),
  ]);

  return readDownloadText(download);
}

async function readDownloadText(download: Download) {
  const stream = await download.createReadStream();
  if (!stream) {
    throw new Error("Não foi possível ler a exportação CSV.");
  }

  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }

  return Buffer.concat(chunks).toString("utf8");
}

async function getTestProfile() {
  const email = requiredEnv("LOCAL_TEST_ADMIN_EMAIL");
  const { data, error } = await adminClient()
    .from("users")
    .select("id, tenant_id")
    .eq("email", email)
    .single<{ id: string; tenant_id: string }>();

  if (error) throw error;
  return { userId: data.id, tenantId: data.tenant_id };
}

let cachedAdmin: SupabaseClient | null = null;

function adminClient() {
  if (!cachedAdmin) {
    cachedAdmin = createClient(
      requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
      requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        realtime: {
          transport: WebSocket as never,
        },
      }
    );
  }

  return cachedAdmin;
}

function readEnvFile(): EnvMap {
  return Object.fromEntries(
    readFileSync(".env", "utf8")
      .split(/\r?\n/)
      .map((line) => {
        const index = line.indexOf("=");
        return index < 0 ? [line, ""] : [line.slice(0, index), line.slice(index + 1)];
      })
  );
}

function requiredEnv(name: string) {
  const value = env[name]?.trim() || process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} ausente para smoke autenticado.`);
  }

  return value;
}
