import { describe, expect, it } from "vitest";
import { summarizeTenantConfigAuditFields } from "@/helpers/tenant-config/audit";

describe("tenant config audit summaries", () => {
  it("summarizes changed business fields without exposing raw config", () => {
    const changed = summarizeTenantConfigAuditFields(
      {
        salesFramework: "BANT",
        idealCustomerProfile: "SaaS B2B",
        productPainPoints: ["Rampagem lenta"],
        commonObjections: ["Sem budget"],
        averageTicket: 30000,
        market: "SaaS",
        decisionCriteria: ["ROI"],
      },
      {
        salesFramework: "SPIN",
        idealCustomerProfile: "SaaS B2B enterprise",
        productPainPoints: ["Rampagem lenta", "Baixa aderência"],
        commonObjections: ["Sem budget"],
        averageTicket: 50000,
        market: "SaaS",
        decisionCriteria: ["ROI"],
      }
    );

    expect(changed).toEqual([
      "Framework de vendas",
      "ICP",
      "Dores do produto",
      "Ticket médio",
    ]);
  });

  it("falls back when the audit does not contain material changes", () => {
    expect(
      summarizeTenantConfigAuditFields(
        { salesFramework: "SPIN" },
        { salesFramework: "SPIN" }
      )
    ).toEqual(["Sem alteração material"]);
  });
});
