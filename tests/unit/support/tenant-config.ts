import { expect } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";

export const tenantConfigPayload = {
  salesFramework: "BANT" as const,
  idealCustomerProfile: "Empresas SaaS B2B com 10 a 50 SDRs",
  productPainPoints: ["Rampagem lenta", "Baixa padronização"],
  commonObjections: ["Sem budget", "Ja treinamos internamente"],
  averageTicket: 42000,
  market: "SaaS B2B",
  decisionCriteria: ["ROI", "segurança", "tempo de implantação"],
};

export function expectTenantConfigPersistence({
  result,
  requireActionActor,
  updateTenantConfig,
  persistedConfig,
  payload,
}: {
  result: unknown;
  requireActionActor: ReturnType<typeof import("vitest").vi.fn>;
  updateTenantConfig: ReturnType<typeof import("vitest").vi.fn>;
  persistedConfig: unknown;
  payload: unknown;
}) {
  expect(result).toMatchObject({ ok: true, config: persistedConfig });
  expect(requireActionActor).toHaveBeenCalledWith("admin");
  expect(updateTenantConfig).toHaveBeenCalledWith(
    expect.objectContaining({ tenant: demoTenant, user: demoUsers[0] }),
    payload
  );
}
