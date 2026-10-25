import { describe, expect, it } from "vitest";
import { sellerDuration, sellerPage } from "@/helpers/sellers";
import { sellerInputSchema, sellerUpdateSchema } from "@/lib/validation/sellers";

const sellers = Array.from({ length: 8 }, (_, index) => ({ id: String(index), name: index ? `Pessoa ${index}` : "João Santos", email: `pessoa${index}@example.test`, currentLevel: index % 2, attempts: index, averageMessages: null, averageActiveMs: null, winRate: null, lastTrainingAt: null }));

describe("seller directory", () => {
  it("normalizes search and combines it with the current stage", () => {
    expect(sellerPage(sellers, { search: " JOAO ", stage: "0", sort: "active", page: 1 }).items.map((seller) => seller.id)).toEqual(["0"]);
    expect(sellerPage(sellers, { search: "joao", stage: "1", sort: "active", page: 1 }).total).toBe(0);
  });
  it("orders a copy and clamps pagination after filtering", () => {
    const result = sellerPage(sellers, { search: "", stage: "all", sort: "active", page: 10 });
    expect(result.items.map((seller) => seller.id)).toEqual(["1", "0"]);
    expect(result.page).toBe(2);
    expect(sellers[0].id).toBe("0");
  });
  it("puts missing training dates last in recent ordering", () => {
    const result = sellerPage([{ ...sellers[0], lastTrainingAt: "2026-10-21T12:00:00Z" }, sellers[1]], { search: "", stage: "all", sort: "recent", page: 1 });
    expect(result.items[0].id).toBe("0");
  });
});

describe("seller duration", () => {
  it("shows minutes and seconds, keeping hours as minutes", () => {
    expect(sellerDuration(300000)).toBe("5 minutos");
    expect(sellerDuration(90000)).toBe("1 minuto 30 segundos");
    expect(sellerDuration(3723000)).toBe("62 minutos 3 segundos");
    expect(sellerDuration(0)).toBe("0 segundos");
  });
  it("keeps missing evidence distinct from zero", () => {
    expect(sellerDuration(null)).toBe("—");
  });
});

describe("seller input boundary", () => {
  it("normalizes contact data and refuses client supplied permissions or tenant", () => {
    expect(sellerInputSchema.parse({ fullName: "  João Santos  ", email: "  JOAO@example.test " })).toEqual({ fullName: "João Santos", email: "joao@example.test" });
    expect(sellerInputSchema.safeParse({ fullName: "João Santos", email: "joao@example.test", role: "admin", tenantId: "foreign" }).success).toBe(false);
    expect(sellerUpdateSchema.safeParse({ id: "not-a-uuid", fullName: "João Santos", email: "joao@example.test" }).success).toBe(false);
  });
});
