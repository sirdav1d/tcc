import { describe, expect, it } from "vitest";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";

describe("tenant config form helpers", () => {
  it("rejects empty lists and an invalid average ticket", () => {
    expect(
      tenantConfigPayloadSchema.safeParse({
        salesFramework: "BANT",
        idealCustomerProfile: "SaaS B2B",
        productPainPoints: [],
        commonObjections: [],
        averageTicket: -1,
        market: "Tecnologia",
        decisionCriteria: [],
      }).success
    ).toBe(false);
  });

  it("coerces a valid ticket and normalizes list entries at the validation boundary", () => {
    const result = tenantConfigPayloadSchema.safeParse({
      salesFramework: "BANT",
      idealCustomerProfile: " Empresas SaaS B2B ",
      productPainPoints: [" Rampagem lenta "],
      commonObjections: [" Sem budget "],
      averageTicket: "42000",
      market: " Tecnologia ",
      decisionCriteria: [" ROI "],
      icpCriteria: null,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({
      salesFramework: "BANT",
      productPainPoints: ["Rampagem lenta"],
      averageTicket: 42000,
      decisionCriteria: ["ROI"],
    });
  });

});
