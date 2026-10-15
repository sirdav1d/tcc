import { expect, test } from "@playwright/test";

test.describe("public navigation and demo workspace", () => {
  test("opens signup and switches the authentication form without submitting data", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await page.getByRole("link", { name: "Criar conta grátis", exact: true }).first().click();
    await expect(page).toHaveURL(/\/auth$/);

    await page.getByRole("tab", { name: "Criar conta", exact: true }).click();
    await expect(page.getByLabel("Nome completo")).toBeVisible();
    const email = page.getByLabel("Email", { exact: true });
    await email.fill("invalid-email");
    expect(await email.evaluate((input: HTMLInputElement) => input.validity.typeMismatch)).toBe(true);

    await page.getByRole("tab", { name: "Entrar", exact: true }).click();
    await expect(page.getByLabel("Nome completo")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeEnabled();
  });

  test("follows landing section links and opens the demo dashboard", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Navegação pública" }).getByRole("link", { name: "Como funciona" }).click();
    await expect(page).toHaveURL(/#como-funciona$/);
    await page.getByRole("link", { name: "Conhecer o dashboard" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    const navigation = page.getByRole("navigation", { name: "Navegação da aplicação" });
    await expect(navigation.getByRole("link", { name: "Performance" })).toHaveAttribute("aria-current", "page");

    await page.getByLabel("De", { exact: true }).fill("2026-10-01");
    await page.getByLabel("Até", { exact: true }).fill("2026-10-14");
    await page.getByRole("button", { name: "Aplicar período" }).click();
    await expect(page).toHaveURL(/from=2026-10-01&to=2026-10-14/);
    await page.screenshot({ caret: "initial", fullPage: true, path: testInfo.outputPath("dashboard.png") });
  });

  test("opens the simulator from the landing and retains its accessible controls", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Ver simulador", exact: true }).click();
    await expect(page).toHaveURL(/\/sdr$/);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Avançar" }).click();
    await expect(dialog.getByRole("button", { name: "Voltar" })).toBeVisible();
  });
});
