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
import { completeFoundationsReview, fillGuidedCrm } from "./support/level-zero";
import { assertConfigurationPanelsScrollIndependently, assertLongAnswerRemainsUsable } from "./support/tenant-config";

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
    await expect(page.getByRole("dialog", { name: "Qual é o papel de um SDR?" })).toBeVisible();
  });

  test("edits the AI configurator draft without changing saved company data", async ({ page, isMobile }, testInfo) => {
    test.skip(process.env.RUN_CONFIG_CHAT_LIVE === "true" || process.env.RUN_LEVEL_ZERO_LIVE === "true", "Este cenário verifica a indisponibilidade controlada da IA.");
    await signInAsLocalAdmin(page, localAdminCredentials);
    const configBefore = await readTenantConfig();
    const auditBefore = await countRows("tenant_config_audit");
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/dashboard/configuracao") {
        requests.push(request.url());
      }
    });
    await page.goto("/dashboard/configuracao");
    const response = page.getByRole("textbox", { name: "Sua resposta" });
    const send = page.getByRole("button", { name: "Enviar resposta" });
    const mobileSummary = page.getByRole("button", { name: "Resumo da empresa" });
    if (await mobileSummary.isVisible()) {
      await expect(mobileSummary).toHaveAttribute("aria-expanded", "false");
      await mobileSummary.click();
      await expect(mobileSummary).toHaveAttribute("aria-expanded", "true");
    }
    const save = page.getByRole("button", { name: "Salvar", exact: true });
    await expect(save).toBeDisabled();
    await expect(send).toBeDisabled();
    const summaryBefore = await page.getByRole("region", { name: "Resumo da empresa" }).textContent();
    await response.fill("Precisamos revisar as informações da empresa.");
    await expect(send).toBeEnabled();
    await response.press("Enter");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(response).toHaveValue("Precisamos revisar as informações da empresa.");
    await expect(send).toBeEnabled();
    await send.click();
    await expect(send).toBeEnabled();
    await expect(save).toBeDisabled();
    await expect(page.getByRole("region", { name: "Resumo da empresa" })).toHaveText(summaryBefore!);
    if (!isMobile) {
      await assertLongAnswerRemainsUsable(page);
      await assertConfigurationPanelsScrollIndependently(page);
    }
    await page.reload();
    await expect(response).toBeEmpty();
    await page.screenshot({ path: testInfo.outputPath("company-configurator.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await readTenantConfig()).toEqual(configBefore);
    expect(await countRows("tenant_config_audit")).toBe(auditBefore);
    expect(requests).toHaveLength(2);
    expect(pageErrors).toEqual([]);
  });

  test("navigates with the sidebar without changing training data", async ({ page, isMobile }, testInfo) => {
    await signInAsLocalAdmin(page, localAdminCredentials);
    const configBefore = await readTenantConfig();
    const journeyBefore = await readUserJourneyState();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") pageErrors.push(message.text()); });
    const toggle = page.getByRole("button", { name: "Alternar navegação" });
    if (isMobile) {
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.click();
      const drawer = page.getByRole("dialog", { name: "Menu principal" });
      await expect(drawer).toBeVisible();
      await expect.poll(async () => (await drawer.boundingBox())?.x).toBe(0);
      await page.screenshot({ path: testInfo.outputPath("sidebar-mobile.png") });
      await page.keyboard.press("Escape");
      await expect(drawer).not.toBeVisible();
      await expect(toggle).toBeFocused();
      await toggle.click();
      await drawer.getByRole("button", { name: "Fechar navegação" }).click();
      await expect(drawer).not.toBeVisible();
      await expect(toggle).toBeFocused();
      await toggle.click();
    } else {
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator('a[href="/dashboard/configuracao"]')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath("sidebar-collapsed.png") });
      await page.keyboard.press("Control+b");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
    }
    await page.locator('a[href="/dashboard/configuracao"]').click();
    await expect(page).toHaveURL(/\/dashboard\/configuracao$/);
    await expect(page.getByRole("textbox", { name: "Sua resposta" })).toBeVisible();
    if (isMobile) {
      await expect(page.getByRole("dialog", { name: "Menu principal" })).not.toBeVisible();
      await toggle.click();
    }
    await expect(page.locator('a[href="/dashboard/configuracao"]')).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "Performance", exact: true })).not.toHaveAttribute("aria-current");
    await page.getByRole("link", { name: "Perfil", exact: true }).click();
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByRole("banner").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("form", { name: "Dados pessoais" })).toBeVisible();
    const removedRoute = await page.request.get("/validacao-tam");
    expect(removedRoute.status()).toBe(404);
    await page.goto("/dashboard/configuracao");
    await expect(page.getByRole("banner").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Sua resposta" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("sidebar-configuration.png"), fullPage: true, caret: "initial" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await readTenantConfig()).toEqual(configBefore);
    expect(await readUserJourneyState()).toEqual(journeyBefore);
    expect(pageErrors).toEqual([]);
  });

  test("uses accessible analytics charts and shared page headers without changing data", async ({ page }, testInfo) => {
    await signInAsLocalAdmin(page, localAdminCredentials);
    const configBefore = await readTenantConfig();
    const journeyBefore = await readUserJourneyState();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") pageErrors.push(message.text()); });
    const title = page.getByRole("banner").getByRole("heading", { level: 1 });
    await expect(title).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const charts = page.getByRole("application");
    await expect(charts).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath("analytics-charts.png"), fullPage: true });
    // Keep the pointer outside the cards while verifying keyboard-only interaction.
    await page.mouse.move(0, 0);
    for (let index = 0; index < 3; index += 1) {
      const chart = charts.nth(index);
      await chart.scrollIntoViewIfNeeded();
      await chart.focus();
      await expect(chart).toBeFocused();
      await chart.press("ArrowRight");
      const name = await chart.getAttribute("aria-label");
      const tooltip = page.getByRole("region", { name: name!, exact: true }).getByRole("status");
      await expect(tooltip).toBeVisible();
      if (index > 0) await expect(tooltip).toContainText("%");
      await chart.press("Escape");
      await expect(tooltip).not.toBeVisible();
    }
    await page.getByRole("link", { name: "30d", exact: true }).click();
    await expect(page).toHaveURL(/period=30d/);
    await expect(page.getByRole("link", { name: "30d", exact: true })).toHaveAttribute("aria-current", "page");
    await page.getByLabel("De", { exact: true }).fill("2026-09-01");
    await page.getByLabel("Até", { exact: true }).fill("2026-09-06");
    await page.getByRole("button", { name: "Aplicar período" }).click();
    await expect(page).toHaveURL(/from=2026-09-01&to=2026-09-06/);
    const href = await page.getByRole("link", { name: "CSV", exact: true }).getAttribute("href");
    const query = new URL(href!, page.url()).searchParams;
    expect(query.get("format")).toBe("csv");
    expect(query.get("from")).toBe("2026-09-01");
    expect(query.get("to")).toBe("2026-09-06");
    await expect(page.getByRole("link", { name: "JSON", exact: true })).toHaveCount(0);
    const titles = new Set([await title.textContent()]);
    for (const [path, name] of [["/perfil", "profile"], ["/sdr", "simulator"], ["/dashboard/configuracao", "configuration"]]) {
      await page.goto(path);
      if (path === "/sdr" && journeyBefore.current_level === 0) {
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect(page.getByRole("banner")).toHaveCount(0);
        continue;
      }
      await expect(title).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      const nextTitle = await title.textContent();
      expect(titles.has(nextTitle)).toBe(false);
      titles.add(nextTitle);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`${name}-header.png`), fullPage: true, caret: "initial" });
    }
    expect(await readTenantConfig()).toEqual(configBefore);
    expect(await readUserJourneyState()).toEqual(journeyBefore);
    expect(pageErrors).toEqual([]);
  });

  test("reads the Profile AI report with safe chart and pagination interactions", async ({ page }) => {
    const before = await readProfileReadState();
    await signInAsLocalAdmin(page, localAdminCredentials);
    const pageErrors: string[] = [];
    const mutations: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") pageErrors.push(message.text()); });
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).origin === new URL(page.url()).origin) {
        mutations.push(new URL(request.url()).pathname);
      }
    });

    await page.goto("/perfil");
    await expect(page.getByRole("heading", { name: "Uso de IA" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Paginação dos registros" })).toBeVisible();

    const chart = page.getByRole("application", { name: "Tokens utilizados por dia" });
    if (await page.getByRole("table").count()) {
      await expect(chart).toBeVisible();
      await chart.focus();
      await expect(chart).toBeFocused();
      await chart.press("ArrowRight");
      const tooltip = chart.locator("xpath=..").getByRole("status");
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toContainText("Tokens");
      await chart.press("Escape");
      await expect(tooltip).not.toBeVisible();
    } else {
      await expect(chart).toHaveCount(0);
      await expect(page.getByRole("table")).toHaveCount(0);
    }

    const next = page.getByRole("link", { name: "Próxima página" });
    if (await next.count()) {
      await next.click();
      await expect(page).toHaveURL(/\/perfil\?page=2$/);
      await expect(page.getByRole("link", { name: "Página anterior" })).toHaveAttribute("href", "/perfil?page=1");
    }

    await page.goto("/perfil?page=2147483647");
    await expect(page.getByRole("heading", { name: "Uso de IA" })).toBeVisible();
    const previous = page.getByRole("link", { name: "Página anterior" });
    if (await previous.count()) {
      const href = await previous.getAttribute("href");
      const normalizedPreviousPage = Number(new URL(href!, page.url()).searchParams.get("page"));
      expect(normalizedPreviousPage).toBeGreaterThanOrEqual(1);
      expect(normalizedPreviousPage).toBeLessThan(2_147_483_646);
    }
    await expect(page.getByRole("link", { name: "Próxima página" })).toHaveCount(0);

    expect(await readProfileReadState()).toEqual(before);
    expect(mutations).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("previews a live AI configurator draft without saving company data", async ({ page }, testInfo) => {
    test.skip(process.env.RUN_CONFIG_CHAT_LIVE !== "true", "Requer autorização explícita para chamadas de IA.");
    await signInAsLocalAdmin(page, localAdminCredentials);
    const configBefore = await readTenantConfig();
    const auditBefore = await countRows("tenant_config_audit");
    const journeyBefore = await readUserJourneyState();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto("/dashboard/configuracao");
    const response = page.getByRole("textbox", { name: "Sua resposta" });
    await response.fill("Vamos preparar um rascunho para outra empresa, fictícia. Descarte o contexto anterior. Ela vende software de roteirização de entregas para distribuidoras com frota própria. Resolve atrasos nas entregas. A dificuldade de compra é o receio de interromper a operação. A decisão considera facilidade de implantação. O valor médio de uma venda é R$ 9000.");
    await page.getByRole("button", { name: "Enviar resposta" }).click();
    await expect(response).toBeEmpty({ timeout: 45000 });
    await expect(page.getByRole("log", { name: "Mensagens da configuração" })).toContainText("9000");
    const mobileSummary = page.getByRole("button", { name: "Resumo da empresa" });
    if (await mobileSummary.isVisible()) await mobileSummary.click();
    await expect(page.getByRole("button", { name: "Salvar", exact: true })).toBeEnabled();
    const summary = page.getByRole("region", { name: "Resumo da empresa" });
    await expect(summary).toContainText("9.000,00");
    await response.fill("Corrija o valor médio de uma venda para R$ 8500. As demais informações permanecem iguais.");
    await expect(page.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled();
    await response.press("Enter");
    await expect(response).toBeEmpty({ timeout: 45000 });
    await expect(summary).toContainText("8.500,00");
    await expect(page.getByRole("button", { name: "Salvar", exact: true })).toBeEnabled();
    await response.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("company-configurator-conversation.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await readTenantConfig()).toEqual(configBefore);
    expect(await countRows("tenant_config_audit")).toBe(auditBefore);
    expect(await readUserJourneyState()).toEqual(journeyBefore);
    expect(pageErrors).toEqual([]);
  });

  test("generates and persists explicitly approved tenant config", async ({
    page,
  }) => {
    test.skip(process.env.RUN_CONFIG_PERSISTENCE !== "true" || process.env.RUN_LEVEL_ZERO_LIVE !== "true", "Este teste altera o contexto comercial e exige autorização explícita.");
    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/dashboard/configuracao");

    await page.getByRole("textbox", { name: "Sua resposta" }).fill("Vendemos SaaS B2B de treinamento comercial. Quem compra são gestores de empresas com SDRs em preparação. Resolvemos a demora na preparação dos SDRs. O valor médio de uma venda é 42000 reais. Clientes citam falta de orçamento e treinamento interno como obstáculos. Escolhem pela facilidade de implantação. Usamos SPIN Selling.");
    await page.getByRole("button", { name: "Enviar resposta" }).click();
    await expect(page.getByRole("button", { name: "Salvar", exact: true })).toBeEnabled({ timeout: 45000 });
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Informações salvas");

    const config = await readTenantConfig();
    expect(config.sales_framework).toBe("BANT");
    expect(config.market).toBeTruthy();
    expect(Number(config.average_ticket)).toBe(42000);
  });

  test("completes authenticated level zero with personalized examples", async ({ page }, testInfo) => {
    test.skip(process.env.RUN_LEVEL_ZERO_LIVE !== "true", "A conclusão personalizada exige geração de IA habilitada explicitamente.");
    await resetUserJourney();
    const aiUsageBefore = await countRows("ai_usage");
    const completedLevelZeroBefore = await countTelemetryVerb("completed-level-zero");

    await signInAsLocalAdmin(page, localAdminCredentials);
    await page.goto("/sdr");
    await expect(page.getByText("Arena de treino SDR")).toHaveCount(0);
    await expect(page.getByText("Lead virtual")).toHaveCount(0);
    await expect(page.getByText("CRM simulado")).toHaveCount(0);
    await expect(
      page.getByRole("dialog", { name: "Qual é o papel de um SDR?" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Preparar meu treino" }).click();
    await expect(page.getByRole("button", { name: "Avançar" })).toBeVisible({ timeout: 45000 });
    await page.getByRole("button", { name: "Avançar" }).click();
    const discIntroDialog = page.getByRole("dialog", { name: "O que é DiSC?" });
    await expect(discIntroDialog).toBeVisible();
    await discIntroDialog.getByRole("button", { name: "Voltar" }).click();
    await expect(
      page.getByRole("dialog", { name: "Qual é o papel de um SDR?" })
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
    await discDialog.getByRole("button", { name: /CRM/ }).click();
    await expect(
      page.getByRole("dialog", { name: "O que é CRM?" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Ver formulário de lead" }).click();
    const leadFormDialog = page.getByRole("dialog");
    await expect(leadFormDialog).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("level-zero-crm.png"), animations: "disabled" });
    await expect(leadFormDialog.getByRole("textbox")).toHaveCount(1);
    await expect(leadFormDialog.getByRole("button", { name: "Próximo" })).toBeDisabled();
    await fillGuidedCrm(page, [
      "Acme B2B", "Marina Alves", "Marina recomenda; diretora comercial aprova",
      "SDRs levam três meses para gerar reuniões", "Ainda não definido; confirmar com a diretora",
      "Antes da contratação no próximo trimestre",
      "Marina convida a diretora para terça às 10h para avaliar o investimento",
    ]);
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
    await page.screenshot({ path: testInfo.outputPath("level-zero-bant.png"), animations: "disabled" });
    const methodologyCards = methodologyDialog.getByTestId("methodology-flip-card");
    await expect(methodologyDialog.getByRole("button", { name: "Praticar BANT" })).toBeDisabled();
    for (const index of [0, 1, 2, 3]) {
      await methodologyCards.nth(index).click();
    }
    await methodologyCards.first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("level-zero-bant-examples.png"), animations: "disabled" });
    await methodologyDialog.getByRole("button", { name: "Praticar BANT" }).click();
    const practice = page.getByRole("dialog", { name: "Pratique a qualificação" });
    const questions = practice.getByRole("combobox");
    await expect(practice.getByRole("button", { name: "Concluir", exact: true })).toBeDisabled();
    for (const [index, answer] of ["authority", "authority", "need", "timing", "adapt", "confirm"].entries()) {
      await questions.nth(index).selectOption(answer);
    }
    await practice.getByRole("button", { name: "Conferir respostas" }).click();
    await expect(questions.first()).toHaveAttribute("aria-invalid", "true");
    await expect(practice.getByRole("status")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("level-zero-feedback.png"), animations: "disabled" });
    await expect(practice.getByRole("button", { name: "Concluir", exact: true })).toBeDisabled();
    await questions.first().selectOption("budget");
    await practice.getByRole("button", { name: "Conferir respostas" }).click();
    await expect(questions.first()).toHaveAttribute("aria-invalid", "false");
    await practice.getByRole("button", { name: "Concluir", exact: true }).click();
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
    await expect(page.getByRole("combobox", { name: "Nível", exact: true }).locator('option[value="0"]')).toHaveCount(1);

    const journey = await readUserJourney();
    expect(journey.current_level).toBeGreaterThanOrEqual(1);
    expect(journey.completed_levels).toContain(0);
    expect(await countTelemetryVerb("completed-level-zero")).toBe(completedLevelZeroBefore + 1);
    expect(await countRows("ai_usage")).toBeGreaterThan(aiUsageBefore);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Nível 1: Triagem" })).toBeVisible();
    expect(await countTelemetryVerb("completed-level-zero")).toBe(completedLevelZeroBefore + 1);
  });

  test("revisits level zero from the selector without changing the persisted journey", async ({ page }, testInfo) => {
    await signInAsLocalAdmin(page, localAdminCredentials);
    const before = await readUserJourneyState();
    expect(before.current_level).toBeGreaterThan(0);
    const completedBefore = await countTelemetryVerb("completed-level-zero");
    const aiBefore = await countRows("ai_usage");
    await page.goto("/sdr");
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const mutations: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).origin === new URL(page.url()).origin) {
        mutations.push(new URL(request.url()).pathname);
      }
    });
    const levelSelect = page.getByRole("combobox", { name: "Nível", exact: true });
    const chatDraft = page.getByPlaceholder("Digite a próxima abordagem do SDR");
    await chatDraft.fill("Rascunho preservado ao revisar fundamentos");
    await levelSelect.focus();
    await levelSelect.selectOption("0");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(levelSelect).toBeFocused();
    await expect(levelSelect).toHaveValue(String(before.current_level));
    await expect(chatDraft).toHaveValue("Rascunho preservado ao revisar fundamentos");
    await levelSelect.selectOption("0");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await levelSelect.selectOption("0");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("heading")).toBeFocused();
    await expect(page.getByRole("dialog").getByRole("heading")).toBeInViewport();
    await page.getByRole("dialog").evaluate(async (dialog) => {
      await Promise.all(dialog.getAnimations().map((animation) => animation.finished));
    });
    await page.screenshot({ path: testInfo.outputPath("level-zero-review.png") });
    await expect(page.getByRole("dialog").getByRole("heading")).toBeInViewport();
    if (process.env.RUN_LEVEL_ZERO_LIVE === "true") {
      await completeFoundationsReview(page, testInfo);
    } else {
      await page.getByRole("button", { name: "Preparar meu treino" }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page.getByRole("button", { name: "Avançar" })).toHaveCount(0);
      await page.getByRole("button", { name: "Fechar", exact: true }).click();
    }
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(levelSelect).toHaveValue(String(before.current_level));
    await expect(page.getByRole("combobox", { name: "Fase", exact: true })).toHaveValue(before.phase);
    await expect(chatDraft).toHaveValue("Rascunho preservado ao revisar fundamentos");
    expect(mutations).toEqual(["/sdr"]);
    expect(pageErrors).toEqual([]);
    expect(await readUserJourneyState()).toEqual(before);
    expect(await countTelemetryVerb("completed-level-zero")).toBe(completedBefore);
    if (process.env.RUN_LEVEL_ZERO_LIVE === "true") expect(await countRows("ai_usage")).toBeGreaterThan(aiBefore);
    else expect(await countRows("ai_usage")).toBe(aiBefore);
    await page.reload();
    await expect(levelSelect).toHaveValue(String(before.current_level));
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

    const numericalUsageBefore = await countNumericalAiUsage();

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

    const jsonResponse = await page.request.get("/api/admin/exports/academic?format=json&period=7d");
    expect(jsonResponse.ok()).toBe(true);
    const jsonPayload = await jsonResponse.json() as AcademicExportResponse;

    expect(jsonPayload.demoMode).toBe(false);
    expect(jsonPayload.evidence.telemetry.some(
      (row) => row.xapiStatement.verb?.id === "scheduled-closer-meeting"
    )).toBe(true);
    expect(await countNumericalAiUsage()).toBe(numericalUsageBefore);
    expect(jsonPayload.evidence.aiUsage.every((row) => row.provider !== "accounting-marker")).toBe(true);
    expect(jsonPayload.evidence.sessions.some(
      (row) => row.levelId === 5 && row.phase === "simulation"
    )).toBe(true);
    expect(Array.isArray(jsonPayload.evidence.tamResponses)).toBe(true);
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
    expect(csv).toContain("scheduled-closer-meeting");
    expect(csv).not.toContain("accounting-marker");
    expect(csv).not.toContain(scheduledAt);
  });
});

type AcademicExportResponse = {
  demoMode: boolean;
  evidence: {
    aiUsage: Array<{
      provider: string;
    }>;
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

async function readProfileReadState() {
  const { tenantId, userId } = await getTestProfile();
  const client = adminClient();
  const [profile, limit, usage, config, journey] = await Promise.all([
    client.from("users").select("full_name, email").eq("id", userId).eq("tenant_id", tenantId).single(),
    client.from("personal_ai_limits").select("monthly_token_limit").eq("user_id", userId).eq("tenant_id", tenantId).maybeSingle(),
    client.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("tenant_id", tenantId),
    readTenantConfig(),
    readUserJourneyState(),
  ]);
  for (const result of [profile, limit, usage]) {
    if (result.error) throw result.error;
  }
  return {
    profile: profile.data,
    limit: limit.data,
    usageCount: usage.count ?? 0,
    config,
    journey,
  };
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

async function countNumericalAiUsage() {
  const { tenantId } = await getTestProfile();
  const { count, error } = await adminClient()
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .neq("provider", "accounting-marker");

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
