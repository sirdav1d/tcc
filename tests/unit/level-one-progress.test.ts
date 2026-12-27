import { describe, expect, it } from "vitest";
import { buildLevelOneIntroduction, buildLevelOneProgress, criterionView, levelOneSupport } from "@/helpers/game/level-one-progress";
import { LEVEL_TWO_INTRODUCTION_QUESTION } from "@/constants/pedagogy";
import type { AttemptChecklistItem } from "@/types/simulation";

const checklist: AttemptChecklistItem[] = [
  { id: "segment", label: "Segmento", state: "pending" },
  { id: "size", label: "Porte mínimo", state: "pending" },
  { id: "red-flag:0", label: "Orçamento abaixo de R$ 800", state: "pending" },
];

describe("buildLevelOneProgress", () => {
  it("prioritizes the vague fact from this turn and maps evidence IDs to checklist IDs", () => {
    expect(buildLevelOneProgress(checklist, "customer-segment").currentStep).toMatchObject({
      factId: "segment", label: "Segmento", instruction: expect.any(String),
    });
    expect(buildLevelOneProgress(checklist, "sales-team-size").currentStep?.factId).toBe("size");
    expect(buildLevelOneProgress(checklist, "red-flag:0").currentStep?.factId).toBe("red-flag:0");
  });

  it("falls back to the first pending criterion when there is no pending vague fact", () => {
    const items = checklist.map((item, index) => ({ ...item, state: index === 0 ? "verified-ok" as const : item.state }));
    expect(buildLevelOneProgress(items, "customer-segment").currentStep?.factId).toBe("size");
    expect(buildLevelOneProgress(checklist, null).currentStep?.factId).toBe("segment");
  });

  it("traz um exemplo de pergunta para cada critério pendente", () => {
    for (const id of ["customer-segment", "sales-team-size", "red-flag:0"])
      expect(buildLevelOneProgress(checklist, id).currentStep?.example).toMatch(/\?$/);
  });

  it("avisa que é preciso perguntar de novo só no critério que ficou sem resposta clara", () => {
    const asked = buildLevelOneProgress(checklist, "red-flag:0").currentStep!;
    const items = checklist.filter((item) => item.id === "red-flag:0");
    const first = buildLevelOneProgress(items, null).currentStep!;
    expect(asked.instruction).toContain(first.instruction);
    expect(asked.instruction).not.toBe(first.instruction);
  });
});

describe("criterionView", () => {
  const flag = (label: string, state: AttemptChecklistItem["state"]) => criterionView({ id: "red-flag:0", label, state });
  it("mostra o limite enquanto o jogador ainda precisa dele", () => {
    for (const state of ["pending", "answered", "verified-blocking"] as const) expect(flag("Orçamento abaixo de R$ 800", state).limit).toContain("R$ 800");
    expect(flag("Orçamento abaixo de R$ 800", "verified-ok").limit).toBeNull();
  });
  it("nunca esconde uma condição sem título próprio nem altera uma sigla", () => {
    expect(flag("CNPJ irregular", "verified-ok").limit).toContain("CNPJ irregular");
  });
});

describe("levelOneSupport", () => {
  it.each([
    ["simulation", "active", null, "guided"], ["boss", "active", 240_001, "independent"], ["boss", "active", 240_000, "assisted"],
    ["boss", "active", null, "independent"], ["simulation", "completed", null, "ended"], ["boss", "game_over", 0, "ended"],
  ] as const)("%s %s com %s ms restantes usa o apoio %s", (phase, status, remainingMs, support) => {
    expect(levelOneSupport({ levelId: 1, phase, status, bossTimeLimitMs: 480_000 }, remainingMs)).toBe(support);
  });

  it.each([2, 3, 4] as const)("no Nível %i o desafio não dá apoio, qualquer que seja o tempo restante", (levelId) => {
    for (const remainingMs of [480_000, 240_000, 1]) expect(levelOneSupport({ levelId, phase: "boss", status: "active", bossTimeLimitMs: 480_000 }, remainingMs)).toBe("independent");
  });
});

describe("buildLevelOneIntroduction", () => {
  it.each([
    [{ leadName: "Renata Lima", seller: { name: "David  Souza", company: "Cernify" } }, "Oi, Renata! Aqui é David, da Cernify. "],
    [{ seller: { name: "", company: "Cernify" } }, "Oi! Aqui é da Cernify. "],
    [{ leadName: "Renata", seller: { name: "David", company: " " } }, "Oi, Renata! Aqui é David. "],
    [{ leadName: "Renata" }, "Oi, Renata! "],
    [{ leadName: "Renata", seller: { name: "David", company: "gmail.com" } }, "Oi, Renata! Aqui é David. "],
    [{ leadName: "Renata", seller: { name: "David", company: "Loja 2.0 Tech" } }, "Oi, Renata! Aqui é David, da Loja 2.0 Tech. "],
  ])("monta a apresentação sem as partes ausentes", (input, start) => {
    expect(buildLevelOneIntroduction(input)).toBe(`${start}Para te indicar a melhor opção, posso fazer algumas perguntas rápidas?`);
  });

  it("termina a apresentação do Nível 2 com a pergunta sobre o problema", () => {
    const seller = { name: "David", company: "Cernify" };
    const levelOne = buildLevelOneIntroduction({ leadName: "Renata", seller });
    const levelTwo = buildLevelOneIntroduction({ leadName: "Renata", seller, levelId: 2 });
    expect(levelTwo).toBe(`${levelOne.slice(0, levelOne.indexOf("Para "))}${LEVEL_TWO_INTRODUCTION_QUESTION}`);
  });
});
