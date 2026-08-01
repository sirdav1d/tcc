import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const context = readFileSync("docs/product-marketing.md", "utf8");

describe("product marketing context", () => {
  it("gives copy skills the approved brand and positioning context", () => {
    expect(context).toContain("Transforme seu método de vendas em performance comercial.");
    expect(context).toContain("Sábio + Cuidador");
    expect(context).toContain("dark-only");
    expect(context).toContain("teal");
    expect(context).toContain("zinc");
    expect(context).toContain("amber");
    expect(context).toContain("yellow");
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
