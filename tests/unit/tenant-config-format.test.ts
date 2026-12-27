import { describe, expect, it } from "vitest";
import { TENANT_CONFIG_FIELD_LABELS, TENANT_CONFIG_REVIEW_MESSAGE } from "@/constants/tenant-config";
import { formatTenantConfigReply, offerConditionsNote } from "@/helpers/tenant-config/format";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";
import type { TenantConfigDraft } from "@/types/tenant-config";
import { tenantConfigPayload } from "./support/tenant-config";

const { salesFramework: _framework, ...payload } = tenantConfigPayload;
void _framework;
const complete: TenantConfigDraft = { ...payload, offerConditions: null };
const incomplete: TenantConfigDraft = { ...complete, averageTicket: null };
const conditions = ["Garantia de 1 ano", "Parcelamento em 12x sem juros", "Entrega em até 5 dias úteis"];
const aiReply = "Quer cadastrar as condições que a empresa oferece?";

describe("conditions reply", () => {
  it("keeps the AI question when the required fields are complete and the conditions were neither answered nor skipped", () => {
    expect(formatTenantConfigReply({ baseline: incomplete, draft: complete, deferredFields: [], reply: aiReply })).toBe(aiReply);
  });

  it("asks for the review when the required fields and the conditions arrive together", () => {
    const draft = { ...complete, offerConditions: conditions };
    expect(formatTenantConfigReply({ baseline: incomplete, draft, deferredFields: [], reply: aiReply })).toBe(TENANT_CONFIG_REVIEW_MESSAGE);
  });

  it("asks for the review when the manager skips the conditions in a complete context", () => {
    expect(formatTenantConfigReply({ baseline: complete, draft: complete, deferredFields: ["offerConditions"], reply: aiReply })).toBe(TENANT_CONFIG_REVIEW_MESSAGE);
  });

  it("names the changed conditions before the review when a complete context changes", () => {
    const draft = { ...complete, offerConditions: conditions };
    const reply = formatTenantConfigReply({ baseline: complete, draft, deferredFields: [], reply: aiReply });
    expect(reply).toContain(TENANT_CONFIG_FIELD_LABELS.offerConditions);
    expect(reply).toContain(TENANT_CONFIG_REVIEW_MESSAGE);
    expect(reply).not.toContain(aiReply);
  });

  it("keeps the AI reply when a complete context changed nothing and nothing was skipped", () => {
    const answered = { ...complete, offerConditions: conditions };
    expect(formatTenantConfigReply({ baseline: answered, draft: answered, deferredFields: [], reply: aiReply })).toBe(aiReply);
  });

  it("does not treat a condition skipped in an earlier turn as skipped now", () => {
    expect(formatTenantConfigReply({
      baseline: complete, baselineDeferredFields: ["offerConditions"], draft: complete, deferredFields: ["offerConditions"], reply: aiReply,
    })).toBe(aiReply);
  });
});

describe("offer conditions note", () => {
  it("asks for the missing conditions up to the minimum the negotiation needs", () => {
    expect(offerConditionsNote(null)).toContain("3");
    expect(offerConditionsNote(["Garantia de 1 ano"])).toContain("2");
    expect(offerConditionsNote(["Garantia de 1 ano", "Entrega em 5 dias"])).toContain("1");
  });

  it("is silent once the negotiation has enough conditions", () => {
    expect(offerConditionsNote(conditions)).toBeNull();
  });
});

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
