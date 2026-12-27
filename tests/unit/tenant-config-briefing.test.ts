import { describe, expect, it } from "vitest";
import { EMPTY_TENANT_CONFIG_DRAFT, EMPTY_TENANT_CONFIG_PAYLOAD } from "@/constants/tenant-config";
import { demoTenantConfig } from "@/constants/demo";
import { buildTenantConfigBriefing, createTenantConfigDraft, toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import { tenantConfigPayload } from "./support/tenant-config";

describe("company briefing data", () => {
  it("includes all confirmed commercial facts without changing the source", () => {
    const draft = structuredClone(tenantConfigPayload);
    const original = structuredClone(draft);
    const paragraphs = buildTenantConfigBriefing(draft);
    const narrative = paragraphs?.join(" ");

    for (const value of [draft.market, draft.idealCustomerProfile, ...draft.productPainPoints, ...draft.commonObjections, ...draft.decisionCriteria]) {
      expect(narrative).toContain(value);
    }
    expect(narrative).toContain("42.000,00");
    expect(draft).toEqual(original);
    expect(buildTenantConfigBriefing(draft)).toEqual(paragraphs);
  });

  it("waits for complete, valid context instead of inventing missing facts", () => {
    expect(buildTenantConfigBriefing(EMPTY_TENANT_CONFIG_DRAFT)).toBeNull();
    expect(buildTenantConfigBriefing({ ...tenantConfigPayload, averageTicket: null })).toBeNull();
    expect(buildTenantConfigBriefing({ ...tenantConfigPayload, productPainPoints: [] })).toBeNull();
  });

  it("preserves a confirmed zero value rather than treating it as missing", () => {
    const paragraphs = buildTenantConfigBriefing({ ...tenantConfigPayload, averageTicket: 0 });
    expect(paragraphs).not.toBeNull();
    expect(paragraphs?.join(" ")).toContain("0,00");
  });

  it("saves an unanswered optional condition list as empty and keeps the required checks", () => {
    expect(toSavableTenantConfig({ ...tenantConfigPayload, offerConditions: null })).toMatchObject({ offerConditions: [] });
    expect(toSavableTenantConfig({ ...tenantConfigPayload, icpCriteria: null })).toBeNull();
  });

  it("reads no offered conditions as unanswered in the draft", () => {
    expect(createTenantConfigDraft({ ...demoTenantConfig, offerConditions: [] }).offerConditions).toBeNull();
    expect(createTenantConfigDraft({ ...demoTenantConfig, offerConditions: ["Garantia de 1 ano"] }).offerConditions).toEqual(["Garantia de 1 ano"]);
  });

  it("includes the offered conditions in the briefing only when there are some", () => {
    const withConditions = buildTenantConfigBriefing({ ...tenantConfigPayload, offerConditions: ["Garantia de 1 ano", "Parcelamento em 12x"] });
    expect(withConditions).toHaveLength(4);
    expect(withConditions?.join(" ")).toContain("Garantia de 1 ano");
    expect(withConditions?.join(" ")).toContain("Parcelamento em 12x");
    expect(buildTenantConfigBriefing({ ...tenantConfigPayload, offerConditions: [] })).toHaveLength(3);
  });

  it("restores the empty onboarding state after reloading a cleared context", () => {
    const draft = createTenantConfigDraft({ ...demoTenantConfig, ...EMPTY_TENANT_CONFIG_PAYLOAD });
    expect(draft).toEqual(EMPTY_TENANT_CONFIG_DRAFT);
    expect(buildTenantConfigBriefing(draft)).toBeNull();
  });
});
