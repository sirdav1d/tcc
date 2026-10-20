import { describe, expect, it } from "vitest";
import { gapLabel } from "@/helpers/analytics/assessments";

describe("analytics assessment labels", () => {
  it("labels known criteria while preserving unknown criteria and standalone violations", () => {
    expect(gapLabel("n3.acknowledged")).toBe("N3: Acolhimento");
    expect(gapLabel("n4.custom-criterion")).toBe("N4: custom-criterion");
    expect(gapLabel("automatic-discount")).toBe("Desconto automático");
    expect(gapLabel("custom-violation")).toBe("custom-violation");
  });
});
