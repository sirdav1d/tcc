import { describe, expect, it } from "vitest";
import { splitTenantConfigLines } from "@/helpers/tenant-config/format";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";

describe("tenant config form helpers", () => {
  it("normalizes non-empty textarea lines before they enter the form state", () => {
    expect(splitTenantConfigLines(" Dor operacional \n\n Ticket alto \n")).toEqual([
      "Dor operacional",
      "Ticket alto",
    ]);
  });

  it("normalizes an empty list and rejects an invalid average ticket", () => {
    expect(splitTenantConfigLines(" \n\n  ")).toEqual([]);
    expect(
      tenantConfigPayloadSchema.safeParse({
        salesFramework: "SPIN",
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
      salesFramework: " SPIN ",
      idealCustomerProfile: " Empresas SaaS B2B ",
      productPainPoints: [" Rampagem lenta "],
      commonObjections: [" Sem budget "],
      averageTicket: "42000",
      market: " Tecnologia ",
      decisionCriteria: [" ROI "],
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({
      salesFramework: "SPIN",
      productPainPoints: ["Rampagem lenta"],
      averageTicket: 42000,
      decisionCriteria: ["ROI"],
    });
  });

});
