import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const context = readFileSync("docs/product-marketing.md", "utf8");

describe("product marketing context", () => {
  it("gives copy skills the approved brand and positioning context", () => {
    expect(context).toContain("Prepare novos vendedores em menos tempo.");
    expect(context).toContain("Treinar, acompanhar, avaliar e decidir");
    expect(context).toContain("Sábio");
    expect(context).toContain("marfim");
    expect(context).toContain("azul-marinho");
    expect(context).toContain("latão");
    expect(context).not.toContain("dark-only");
    expect(context).toContain("simulações avaliadas");
    expect(context).toContain("gaps de competência");
    expect(context).toContain("boss fights");
    expect(context).toContain("barra de paciência");
    expect(context).toContain("xAPI-SG");
  });

  it("keeps internal security behavior out of public marketing language", () => {
    expect(context).not.toMatch(/prompt injection/i);
    expect(context).not.toMatch(/playbook central/i);
  });
});
