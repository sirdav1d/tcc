import { expect, type Page, type TestInfo } from "@playwright/test";

export async function completeFoundationsReview(page: Page, testInfo?: TestInfo) {
  await page.getByRole("button", { name: "Avançar" }).click();
  await expect(page.getByRole("button", { name: "Ver perfis DiSC" })).toBeVisible({ timeout: 45000 });
  await captureStep(page, testInfo, "personalized-intro");
  await page.getByRole("button", { name: "Ver perfis DiSC" }).click();
  for (const profile of ["DiSC D", "DiSC I", "DiSC S", "DiSC C"]) {
    await page.getByRole("button", { name: profile }).click();
  }
  await expectReadableCards(page, "disc-flip-card");
  await captureStep(page, testInfo, "personalized-disc");
  await page.getByRole("button", { name: /CRM/ }).click();
  await page.getByRole("button", { name: "Ver formulário de lead" }).click();
  await captureStep(page, testInfo, "personalized-crm");
  const values = ["Acme B2B", "Marina Alves", "Diretora aprova", "Rampagem lenta", "A confirmar", "Próximo trimestre", "Validar com diretora"];
  await fillLevelZeroCrm(page, values);
  await page.getByRole("button", { name: "Continuar para metodologia" }).click();
  await page.getByRole("button", { name: "Ver mais", exact: true }).click();
  const cards = page.getByTestId("methodology-flip-card");
  for (let index = 0; index < 4; index += 1) await cards.nth(index).click();
  await expectReadableCards(page, "methodology-flip-card");
  await captureStep(page, testInfo, "personalized-bant");
  await page.getByRole("button", { name: "Praticar BANT" }).click();
  await answerLevelZeroPractice(page);
  await captureStep(page, testInfo, "personalized-practice");
  await page.getByRole("button", { name: "Concluir", exact: true }).click();
  const returnButton = page.getByRole("button", { name: /Voltar à arena|Seguir para o Nível 1/ });
  await expect(returnButton).toBeEnabled();
  await returnButton.click();
}

export async function fillLevelZeroCrm(page: Page, values: string[]) {
  const inputs = page.getByRole("dialog").getByRole("textbox");
  await expect(inputs).toHaveCount(values.length);
  for (const [index, value] of values.entries()) await inputs.nth(index).fill(value);
  await expect(page.getByRole("button", { name: "Continuar para metodologia" })).toBeEnabled();
}

async function captureStep(page: Page, info: TestInfo | undefined, name: string) {
  if (!info) return;
  await page.getByRole("dialog").evaluate((dialog) => { dialog.scrollTop = 0; });
  await page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
}

async function expectReadableCards(page: Page, testId: string) {
  const clipped = await page.getByTestId(testId).evaluateAll((buttons) => buttons.flatMap((button) => {
    const face = button.querySelector('span[aria-hidden="false"]');
    if (!face) return [button.getAttribute("aria-label")];
    const elements = [face, ...face.querySelectorAll("span")];
    return elements.some((element) => element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1)
      ? [button.getAttribute("aria-label")] : [];
  }));
  expect(clipped, "Os exemplos precisam estar legíveis sem conteúdo cortado nos cartões").toEqual([]);
}

export async function answerLevelZeroPractice(page: Page) {
  const answers = ["budget", "authority", "need", "timing", "adapt", "confirm"];
  for (const [index, answer] of answers.entries()) {
    const question = page.getByRole("dialog").getByRole("combobox");
    await expect(question).toHaveCount(1);
    await question.selectOption(answer);
    await page.getByRole("button", { name: "Conferir resposta", exact: true }).click();
    await expect(question).toHaveAttribute("aria-invalid", "false");
    if (index < answers.length - 1) await page.getByRole("button", { name: "Próxima", exact: true }).click();
  }
}
