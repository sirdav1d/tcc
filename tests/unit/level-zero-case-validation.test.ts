import { describe, expect, it } from "vitest";
import { LEVEL_ZERO_CASE_MAX_CHARACTERS } from "@/constants/level-zero-ai";
import { levelZeroExampleSchema } from "@/lib/validation/level-zero-examples";
import { logisticsExample } from "./support/level-zero-examples";

describe("bounded learning cases", () => {
  it.each(Object.entries(LEVEL_ZERO_CASE_MAX_CHARACTERS))("rejects %s beyond its content budget", (field, maximum) => {
    expect(levelZeroExampleSchema.safeParse({ ...logisticsExample, [field]: "a".repeat(maximum) }).success).toBe(true);
    const result = levelZeroExampleSchema.safeParse({ ...logisticsExample, purchaseTrigger: "Antes da expansão no próximo trimestre", [field]: "a".repeat(maximum + 1) });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.some(({ path }) => path[0] === field)).toBe(true);
  });

  it("rejects embedded line breaks instead of accepting unbounded narrative blocks", () => {
    expect(levelZeroExampleSchema.safeParse({ ...logisticsExample, purchaseTrigger: "Antes da expansão no próximo trimestre", pain: "Planilhas separadas.\nConferência manual." }).success).toBe(false);
  });
});
