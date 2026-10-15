import { describe, expect, it } from "vitest";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";
import { tenantConfigPayload } from "./support/tenant-config";

describe("fixed sales methodology", () => {
  it("rejects attempts to save another methodology", () => {
    for (const salesFramework of ["SPIN Selling", "MEDDICC", "BANT + SPIN"]) {
      expect(tenantConfigPayloadSchema.safeParse({ ...tenantConfigPayload, salesFramework }).success).toBe(false);
    }
  });

  it("defaults omitted methodology to BANT and accepts the fixed value", () => {
    expect(tenantConfigPayloadSchema.parse({ ...tenantConfigPayload, salesFramework: undefined }).salesFramework).toBe("BANT");
    expect(tenantConfigPayloadSchema.safeParse({ ...tenantConfigPayload, salesFramework: "BANT" }).success).toBe(true);
  });
});
