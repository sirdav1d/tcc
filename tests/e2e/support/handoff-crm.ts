import type { Page } from "@playwright/test";

/** Shared qualification/handoff facts; each scenario supplies its budget, agenda and risk. */
export async function fillHandoffCrm(page: Page, identity: { company: string; contactName: string }, fields: Record<string, string>) {
  const values = {
    Empresa: identity.company, Contato: identity.contactName,
    Dor: "Reduzir rampagem de 90 para 60 dias",
    Autoridade: `CFO aprova; ${identity.contactName} influencia a escolha`,
    Notas: "Sem impedimentos conhecidos",
    "Próximo passo": "Reunião com CFO e closer; validar critério de sucesso: rampagem de 90 para 60 dias",
    ...fields,
  };
  for (const [label, value] of Object.entries(values)) {
    await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByLabel(label, { exact: true }).blur();
  }
}
