import { describe, expect, it } from "vitest";
import { describeIcpSegments, formatIcpCriteria } from "@/helpers/tenant-config/icp";
import { mapTenantConfig } from "@/helpers/simulation/mapping";
import { toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import { icpCriteriaSchema, offerConditionsSchema } from "@/lib/validation/tenant-config";
import { EMPTY_TENANT_CONFIG_DRAFT } from "@/constants/tenant-config";
import type { IcpCriteria } from "@/types/domain";
import type { TenantConfigRow } from "@/types/persistence";
import { tenantConfigPayload } from "./support/tenant-config";

const full: IcpCriteria = {
  segments: ["B2B", "B2C"],
  size: { label: "pessoas em vendas", minimum: 10 },
  redFlags: ["não aceita montagem por terceiros"],
};
const row = (icp: unknown): TenantConfigRow => ({
  id: "c1", tenant_id: "t1", sales_framework: "BANT", ideal_customer_profile: "Empresas SaaS B2B",
  product_pain_points: ["a"], common_objections: ["b"], average_ticket: "100", market: "SaaS",
  decision_criteria: ["c"], icp_criteria: icp, updated_at: "2026-01-01T00:00:00.000Z",
});

describe("icpCriteriaSchema", () => {
  it("accepts valid criteria", () => {
    expect(icpCriteriaSchema.safeParse(full).success).toBe(true);
    expect(icpCriteriaSchema.safeParse({ segments: ["B2C"], size: null, redFlags: [] }).success).toBe(true);
  });

  it("accepts label and red flag at the exact limits", () => {
    const edge = { ...full, size: { label: "a".repeat(60), minimum: 10 }, redFlags: ["a".repeat(160)] };
    expect(icpCriteriaSchema.safeParse(edge).success).toBe(true);
  });

  it.each([
    ["empty segments", { ...full, segments: [] }],
    ["duplicate segments", { ...full, segments: ["B2B", "B2B"] }],
    ["zero minimum", { ...full, size: { label: "pessoas", minimum: 0 } }],
    ["fractional minimum", { ...full, size: { label: "pessoas", minimum: 2.5 } }],
    ["four red flags", { ...full, redFlags: ["aa", "bb", "cc", "dd"] }],
    ["61-char label", { ...full, size: { label: "a".repeat(61), minimum: 10 } }],
    ["161-char red flag", { ...full, redFlags: ["a".repeat(161)] }],
  ])("rejects %s", (_name, value) => {
    expect(icpCriteriaSchema.safeParse(value).success).toBe(false);
  });
});

describe("icpCriteria persistence mapping", () => {
  it("maps invalid or missing criteria to null", () => {
    expect(mapTenantConfig(row({ segments: [] })).icpCriteria).toBeNull();
    expect(mapTenantConfig(row(undefined)).icpCriteria).toBeNull();
  });

  it("maps valid criteria", () => {
    expect(mapTenantConfig(row(full)).icpCriteria).toEqual(full);
  });

  it("only saves a draft with valid criteria", () => {
    const draft = { ...EMPTY_TENANT_CONFIG_DRAFT, ...tenantConfigPayload, salesFramework: undefined };
    expect(toSavableTenantConfig({ ...draft, icpCriteria: null })).toBeNull();
    expect(toSavableTenantConfig({ ...draft, icpCriteria: full })?.icpCriteria).toEqual(full);
  });
});

describe("offerConditionsSchema", () => {
  it("accepts up to eight conditions at the length limits", () => {
    const eight = Array.from({ length: 8 }, (_, index) => `Condição ${index}`);
    expect(offerConditionsSchema.safeParse(eight).success).toBe(true);
    expect(offerConditionsSchema.safeParse(["a".repeat(3), "b".repeat(120)]).success).toBe(true);
  });

  it.each([
    ["nine conditions", Array.from({ length: 9 }, (_, index) => `Condição ${index}`)],
    ["a two-character condition", ["ab"]],
    ["a 121-character condition", ["a".repeat(121)]],
  ])("rejects %s", (_name, value) => {
    expect(offerConditionsSchema.safeParse(value).success).toBe(false);
  });
});

describe("offerConditions persistence mapping", () => {
  it("maps missing or invalid conditions to an empty list", () => {
    expect(mapTenantConfig(row(full)).offerConditions).toEqual([]);
    expect(mapTenantConfig({ ...row(full), offer_conditions: "Garantia de 1 ano" }).offerConditions).toEqual([]);
  });

  it("maps valid conditions", () => {
    expect(mapTenantConfig({ ...row(full), offer_conditions: ["Garantia de 1 ano"] }).offerConditions).toEqual(["Garantia de 1 ano"]);
  });
});

describe("icp helpers", () => {
  it("describes segments", () => {
    const b2b = describeIcpSegments(["B2B"]);
    const b2c = describeIcpSegments(["B2C"]);
    const both = describeIcpSegments(["B2B", "B2C"]);
    expect(new Set([b2b, b2c, both]).size).toBe(3);
    expect(b2b).toContain("B2B");
    expect(b2c).toContain("B2C");
  });

  it("formats criteria omitting absent parts", () => {
    const text = formatIcpCriteria(full);
    expect(text).toContain("10");
    expect(text).toContain("pessoas em vendas");
    expect(text).toContain(full.redFlags[0]);
    expect(text).toContain(describeIcpSegments(full.segments));
    const minimal = formatIcpCriteria({ segments: ["B2C"], size: null, redFlags: [] });
    expect(minimal).toContain(describeIcpSegments(["B2C"]));
    expect(minimal).not.toContain("pessoas em vendas");
    expect(minimal).not.toContain("10");
    expect(minimal.length).toBeLessThan(text.length);
  });
});
