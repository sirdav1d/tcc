import { expect, type Page } from "@playwright/test";

export async function assertConfigurationPanelsScrollIndependently(page: Page) {
  await page.setViewportSize({ width: 1280, height: 600 });
  const summary = page.getByRole("region", { name: "Resumo" });
  const details = page.getByRole("region", { name: "Informações da empresa" });
  const chat = page.getByRole("region", { name: "Conversa sobre o contexto da empresa" });
  const composer = page.getByRole("textbox", { name: "Sua resposta" });
  const save = page.getByRole("button", { name: "Salvar contexto", exact: true });
  const chatBefore = await chat.boundingBox();
  const composerBefore = await composer.boundingBox();
  expect((await summary.boundingBox())?.height).toBe(chatBefore!.height);
  expect((await summary.boundingBox())?.width).toBe(chatBefore!.width);
  const saveBefore = (await save.boundingBox())!;
  expect(saveBefore.y + saveBefore.height).toBe(chatBefore!.y + chatBefore!.height);

  await details.hover();
  await page.mouse.wheel(0, 700);
  await expect.poll(() => details.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await save.boundingBox()).toEqual(saveBefore);
  await expect(save).toBeInViewport();
  await expect(composer).toBeInViewport();
  await expect(page.getByRole("button", { name: "Enviar resposta" })).toBeInViewport();
  expect(await chat.boundingBox()).toEqual(chatBefore);
  expect(await composer.boundingBox()).toEqual(composerBefore);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole("banner").getByRole("heading", { level: 1 })).toBeInViewport();

  await details.focus();
  await page.keyboard.press("Control+Home");
  await expect.poll(() => details.evaluate((element) => element.scrollTop)).toBe(0);
  await page.setViewportSize({ width: 1366, height: 900 });
}

export async function assertLongAnswerRemainsUsable(page: Page) {
  await page.setViewportSize({ width: 1280, height: 400 });
  await page.getByRole("textbox", { name: "Sua resposta" }).fill("Informações complementares para revisar o contexto da empresa.\n".repeat(30));
  await expect(page.getByRole("button", { name: "Enviar resposta" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.setViewportSize({ width: 1366, height: 900 });
}
