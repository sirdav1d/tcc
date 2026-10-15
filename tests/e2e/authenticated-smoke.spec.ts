import { expect, test } from "@playwright/test";
import { createIsolatedFixture, cleanupIsolatedFixture } from "./support/fixtures";

test("authenticates an isolated administrator and preserves private route access", async ({ page }) => {
  const fixture = await createIsolatedFixture();
  try {
    await page.goto("/auth");
    await page.getByLabel("Email", { exact: true }).fill(fixture.email);
    await page.getByLabel("Senha", { exact: true }).fill(fixture.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/sdr(?:\?|$)|\/dashboard(?:\?|$)/);
    for (const route of ["/dashboard", "/contexto-da-empresa", "/perfil", "/sdr"]) {
      await page.goto(route);
      await expect(page.getByRole("navigation", { name: "Navegação da aplicação" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByRole("navigation", { name: "Navegação da aplicação" }).locator('a[aria-current="page"]')).toHaveAttribute("href", route);
    }
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/perfil");
    await expect(page).toHaveURL(/\/auth/);
  } finally {
    await cleanupIsolatedFixture(fixture);
  }
});
