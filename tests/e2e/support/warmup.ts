import type { Page } from "@playwright/test";
import { WARMUPS } from "../../../src/constants/warmups";

export async function completeTriageWarmup(page: Page) {
  for (const [index, answer] of ["investigate", "exclude", "disqualify"].entries()) {
    const option = WARMUPS[1][index].options.find((item) => item.id === answer)!;
    await page.getByRole("radio", { name: option.label }).check();
  }
  await page.getByRole("button", { name: "Conferir respostas" }).click();
}
