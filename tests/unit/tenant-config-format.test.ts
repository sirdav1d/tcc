import { describe, expect, it } from "vitest";
import {
  formatTenantConfigError,
  splitTenantConfigLines,
} from "@/helpers/tenant-config/format";

describe("tenant config form helpers", () => {
  it("normalizes non-empty textarea lines before they enter the form state", () => {
    expect(splitTenantConfigLines(" Dor operacional \n\n Ticket alto \n")).toEqual([
      "Dor operacional",
      "Ticket alto",
    ]);
  });

  it("translates validation field names into the labels shown to admins", () => {
    expect(
      formatTenantConfigError({
        issues: {
          fieldErrors: {
            averageTicket: ["inválido"],
            market: ["obrigatório"],
          },
        },
      })
    ).toBe("Revise: Ticket médio, Mercado");
  });

  it("preserves the server error when there are no field issues", () => {
    expect(formatTenantConfigError({ error: "Sem permissão" })).toBe("Sem permissão");
  });
});
