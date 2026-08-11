import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readSource = (path: string) =>
  existsSync(path) ? readFileSync(path, "utf8") : "";

describe("Living Brand System source", () => {
  it("pins the approved canonical commit", () => {
    expect(existsSync("docs/design-system-sync.md")).toBe(true);

    const syncDocument = readSource("docs/design-system-sync.md");

    expect(syncDocument).toContain(
      "bd25ee2901136cf46bb57100d563ec203c2dbeb8",
    );
    expect(syncDocument).toContain("cópia literal");
    expect(syncDocument).toContain("adaptação de runtime");
    expect(syncDocument).toContain("composição de produto");
  });

  it("keeps the approved positioning and decision sequence", () => {
    expect(existsSync("src/constants/brand.ts")).toBe(true);

    const brandSource = readSource("src/constants/brand.ts");

    expect(brandSource).toContain(
      'headline: "Prepare novos vendedores em menos tempo."',
    );
    expect(brandSource).toContain("Treinar");
    expect(brandSource).toContain("Acompanhar");
    expect(brandSource).toContain("Avaliar");
    expect(brandSource).toContain("Decidir");
  });
});
