import { describe, expect, it } from "vitest";
import {
  formatTenantConfigError,
  getTenantConfigExtractionStatus,
  splitTenantConfigLines,
} from "@/helpers/tenant-config/format";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";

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

  it("normalizes an empty list and rejects an invalid average ticket", () => {
    expect(splitTenantConfigLines(" \n\n  ")).toEqual([]);
    expect(
      tenantConfigPayloadSchema.safeParse({
        salesFramework: "SPIN",
        idealCustomerProfile: "SaaS B2B",
        productPainPoints: [],
        commonObjections: [],
        averageTicket: -1,
        market: "Tecnologia",
        decisionCriteria: [],
      }).success
    ).toBe(false);
  });

  it("falls back safely for empty, unknown and malformed error payloads", () => {
    expect(
      formatTenantConfigError({ issues: { fieldErrors: { customField: ["inválido"] } } })
    ).toBe("Revise: customField");
    expect(formatTenantConfigError({ issues: { fieldErrors: {} }, error: "Falha persistida" })).toBe(
      "Falha persistida"
    );
    expect(formatTenantConfigError([])).toBe("Falha ao salvar");
  });

  it.each([
    ["preview", "Configuração extraída para revisão"],
    ["demo", "Configuração extraída em modo demo"],
    ["persisted", "Configuração extraída e salva no tenant"],
  ] as const)("reports the %s extraction state", (mode, expected) => {
    expect(getTenantConfigExtractionStatus(mode)).toBe(expected);
  });
});
