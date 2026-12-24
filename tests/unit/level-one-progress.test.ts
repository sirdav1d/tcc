import { describe, expect, it } from "vitest";
import { buildLevelOneIntroduction, buildLevelOneProgress, criterionView, levelOneSupport } from "@/helpers/game/level-one-progress";
import { buildLevelTwoProgress, buildPendingDiagnosis } from "@/helpers/game/level-two-progress";
import { LEVEL_ONE_STEP_INSTRUCTIONS, LEVEL_TWO_INTRODUCTION_QUESTION, LEVEL_TWO_STEPS } from "@/constants/pedagogy";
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

  it("marks the decision ready when every applicable criterion is verified", () => {
    const items = checklist.map((item) => ({ ...item, state: "verified-ok" as const }));
    expect(buildLevelOneProgress(items, null)).toMatchObject({ currentStep: null, decisionReady: true });
  });

  it("traz um exemplo de pergunta para cada critério pendente", () => {
    for (const id of ["customer-segment", "sales-team-size", "red-flag:0"])
      expect(buildLevelOneProgress(checklist, id).currentStep?.example).toMatch(/\?$/);
  });

  it("vai direto para a decisão quando uma red flag se confirma, mesmo com critérios pendentes", () => {
    const items = checklist.map((item) => item.id === "red-flag:0" ? { ...item, state: "verified-blocking" as const } : item);
    const progress = buildLevelOneProgress(items, null, "guided");
    expect(progress).toMatchObject({ currentStep: null, decisionReady: true });
  });

  it("dá um exemplo de desqualificação próprio para cada impedimento conhecido e cita a condição nos outros", () => {
    const example = (label: string) => buildLevelOneProgress([{ id: "red-flag:0", label, state: "verified-blocking" }], null).decisionExamples!.disqualify;
    const known = ["Orçamento abaixo de R$ 800", "Entrega em menos de 48 horas", "Revenda ou distribuidor"];
    const examples = known.map(example);
    expect(new Set(examples).size).toBe(known.length);
    known.forEach((label, index) => expect(examples[index]).not.toContain(label));
    expect(example("CNPJ irregular")).toContain("CNPJ irregular");
  });

  it("libera o jogador das outras perguntas quando um impedimento já apareceu", () => {
    const blocking = checklist.map((item) => item.id === "red-flag:0" ? { ...item, state: "verified-blocking" as const } : item);
    const complete = checklist.map((item) => ({ ...item, state: "verified-ok" as const }));
    expect(buildLevelOneProgress(blocking, null).decisionInstruction).not.toBe(buildLevelOneProgress(complete, null).decisionInstruction);
  });

  it("avisa que é preciso perguntar de novo só no critério que ficou sem resposta clara", () => {
    const asked = buildLevelOneProgress(checklist, "red-flag:0").currentStep!;
    const items = checklist.filter((item) => item.id === "red-flag:0");
    const first = buildLevelOneProgress(items, null).currentStep!;
    expect(asked.instruction).toContain(first.instruction);
    expect(asked.instruction).not.toBe(first.instruction);
  });

  it("não dá exemplos de decisão no desafio", () => {
    const items = checklist.map((item) => ({ ...item, state: "answered" as const }));
    expect(buildLevelOneProgress(items, null, "assisted")).toMatchObject({ currentStep: null, decisionReady: true, decisionExamples: null });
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

  it.each([480_000, 240_000, 1])("no Nível 2 o desafio não dá apoio com %i ms restantes", (remainingMs) => {
    expect(levelOneSupport({ levelId: 2, phase: "boss", status: "active", bossTimeLimitMs: 480_000 }, remainingMs)).toBe("independent");
  });
});

describe("buildPendingDiagnosis", () => {
  it("devolve os quatro itens do diagnóstico, na ordem, todos pendentes", () => {
    expect(buildPendingDiagnosis().map(({ id, state }) => ({ id, state }))).toEqual([
      { id: "cause", state: "pending" }, { id: "consequence", state: "pending" }, { id: "impact", state: "pending" }, { id: "summary", state: "pending" },
    ]);
  });
});

describe("buildLevelTwoProgress", () => {
  const [cause, consequence, impact, summary] = LEVEL_TWO_STEPS;
  const diagnosis = (answered: string[] = []): AttemptChecklistItem[] =>
    buildPendingDiagnosis().map((item) => answered.includes(item.id) ? { ...item, state: "answered" as const, answer: "Resposta" } : item);

  it("sugere o primeiro item pendente", () => {
    expect(buildLevelTwoProgress(diagnosis(), null).currentStep).toMatchObject({ factId: cause.id, label: cause.label, instruction: cause.instruction });
    expect(buildLevelTwoProgress(diagnosis([cause.id]), null).currentStep?.factId).toBe(consequence.id);
  });

  it("prioriza o fato vago e avisa que é preciso perguntar de novo", () => {
    const step = buildLevelTwoProgress(diagnosis([cause.id]), consequence.factId).currentStep!;
    expect(step).toMatchObject({ factId: consequence.id, label: consequence.label });
    expect(step.instruction.startsWith(LEVEL_ONE_STEP_INSTRUCTIONS.retry)).toBe(true);
    expect(step.instruction).toContain(consequence.instruction);
  });

  it("sugere o resumo quando os três fatos já foram respondidos", () => {
    expect(buildLevelTwoProgress(diagnosis([cause.id, consequence.id, impact.id]), null).currentStep).toMatchObject({ factId: summary.id, label: summary.label });
  });

  it("traz um exemplo de pergunta para cada item pendente", () => {
    for (const id of [cause.id, consequence.id, impact.id]) {
      const answered = [cause.id, consequence.id, impact.id, summary.id].filter((item) => item !== id);
      expect(buildLevelTwoProgress(diagnosis(answered), null).currentStep?.example).toMatch(/\?$/);
    }
  });

  it("não tem sugestão quando nada está pendente", () => {
    const answered = diagnosis([cause.id, consequence.id, impact.id, summary.id]);
    expect(buildLevelTwoProgress(answered, null)).toMatchObject({ currentStep: null, decisionExamples: null });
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
