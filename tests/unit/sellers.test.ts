import { describe, expect, it } from "vitest";
import { sellerCompactDuration, sellerDuration, sellerPage, sellerScore, teamScore } from "@/helpers/sellers";
import { sellerInputSchema, sellerUpdateSchema } from "@/lib/validation/sellers";

const sellers = Array.from({ length: 8 }, (_, index) => ({ id: String(index), name: index ? `Pessoa ${index}` : "João Santos", email: `pessoa${index}@example.test`, currentLevel: index % 2, attempts: index, averageMessages: null, averageActiveMs: null, winRate: null, lastTrainingAt: null, overall: null }));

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

describe("seller compact duration", () => {
  it("abbreviates minutes and seconds, dropping a zero part", () => {
    expect(sellerCompactDuration(283000)).toBe("4min 43s");
    expect(sellerCompactDuration(300000)).toBe("5min");
    expect(sellerCompactDuration(45999)).toBe("45s");
    expect(sellerCompactDuration(3723000)).toBe("62min 3s");
    expect(sellerCompactDuration(null)).toBe("—");
  });
});

describe("seller score", () => {
  const performance = { attempts: 59, winRate: 97, averageMessages: 7, averageActiveMs: 283000 };

  it("weights wins, messages and time against their targets", () => {
    expect(sellerScore(performance)).toEqual({ score: 91, band: "consistent" });
  });

  it("gives full marks at or below the targets and none at or beyond the limits", () => {
    expect(sellerScore({ ...performance, winRate: 100, averageMessages: 4, averageActiveMs: 120000 })?.score).toBe(100);
    expect(sellerScore({ ...performance, winRate: 50, averageMessages: 20, averageActiveMs: 600000 })).toEqual({ score: 30, band: "support" });
  });

  it("scores missing efficiency as zero when the seller has no wins", () => {
    expect(sellerScore({ attempts: 6, winRate: 0, averageMessages: null, averageActiveMs: null })).toEqual({ score: 0, band: "support" });
  });

  it("places scores on the band thresholds in the higher band", () => {
    expect(sellerScore({ ...performance, winRate: 50, averageMessages: 6, averageActiveMs: 480000 })).toEqual({ score: 50, band: "developing" });
    expect(sellerScore({ ...performance, winRate: 0, averageMessages: 6, averageActiveMs: 240000 })).toEqual({ score: 40, band: "developing" });
    expect(sellerScore({ ...performance, winRate: 50, averageMessages: 6, averageActiveMs: 240000 })).toEqual({ score: 70, band: "consistent" });
  });

  it("withholds the score below the minimum sample of attempts", () => {
    expect(sellerScore({ ...performance, attempts: 4 })).toBeNull();
  });
});

describe("team score", () => {
  const scored = (winRate: number) => ({ attempts: 6, winRate, averageMessages: 6, averageActiveMs: 240000 });

  it("averages only the sellers that already have a score and bands the result like a seller", () => {
    const team = teamScore([scored(50), scored(0), { attempts: 2, winRate: 100, averageMessages: 4, averageActiveMs: 60000 }]);
    expect(team.rating).toEqual({ score: 55, band: "developing" });
    expect(team).toMatchObject({ scoredSellers: 2, totalSellers: 3 });
  });

  it("counts sellers per band, keeping small samples and untrained sellers apart from the scored ones", () => {
    const team = teamScore([scored(100), scored(50), scored(0), { attempts: 0, winRate: null, averageMessages: null, averageActiveMs: null }]);
    expect(team.bands).toEqual({ consistent: 2, developing: 1, support: 0, "small-sample": 1 });
  });

  it("has no rating while no seller reached the minimum sample", () => {
    const team = teamScore([{ attempts: 4, winRate: 100, averageMessages: 4, averageActiveMs: 60000 }]);
    expect(team.rating).toBeNull();
    expect(team).toMatchObject({ scoredSellers: 0, totalSellers: 1, bands: { "small-sample": 1 } });
  });
});
