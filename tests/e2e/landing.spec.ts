import { expect, test } from "@playwright/test";

test.describe("Landing B2B", () => {
  test("renders acquisition, simulator, free access, analytics and security proof points", async ({
    page,
  }, testInfo) => {
    await page.goto("/");

    await expect(page).toHaveTitle("Serious Game SDR");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /performance comercial/
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Serious Game SDR"
    );
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      "content",
      /simulações avaliadas/
    );

    await expect(
      page.getByRole("heading", {
        name: "Transforme seu método de vendas em performance comercial.",
      })
    ).toBeVisible();
    await expect(page.getByText("simulações avaliadas").first()).toBeVisible();
    await expect(page.getByText("gaps de competência").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Criar conta grátis/ }).first()).toHaveAttribute(
      "href",
      "/auth"
    );
    await expect(page.getByRole("link", { name: /Ver simulador/ })).toHaveAttribute(
      "href",
      "/sdr"
    );

    await expect(page.getByText("Nível 4").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "O Labirinto" }).first()).toBeVisible();
    await expect(page.getByText("Paciência 72%")).toBeVisible();
    await expect(page.getByText("CRM simulado")).toBeVisible();
    await expect(page.getByText("Dor").first()).toBeVisible();
    await expect(page.getByText("Autoridade").first()).toBeVisible();
    await expect(page.getByText("Budget").first()).toBeVisible();
    await expect(page.getByText("Próximo passo").first()).toBeVisible();

    await expect(page.getByRole("heading", { name: /O gestor descreve a venda/ })).toBeVisible();
    await expect(page.getByText("JSON validado")).toBeVisible();
    await expect(page.getByText("Acesso gratuito", { exact: true })).toBeVisible();
    await expect(page.getByText("Acesso livre nesta fase")).toBeVisible();
    await expect(page.getByText("Analytics reais de aprendizagem")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Telemetria xAPI-SG" })).toBeVisible();
    await expect(page.getByText("Isolamento multi-tenant")).toBeVisible();
    await expect(page.getByText("Do treinamento ao dashboard")).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.screenshot({
      fullPage: true,
      path: testInfo.outputPath(`landing-${testInfo.project.name}.png`),
    });
  });
});
