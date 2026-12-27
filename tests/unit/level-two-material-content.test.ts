import { describe, expect, it } from "vitest";
import { WARMUPS } from "@/constants/warmups";
import { WARMUP_ANSWERS } from "@/constants/warmup-answers";
import { LEVEL_TWO_OPTION_IDS, LEVEL_TWO_SITUATION_IDS } from "@/constants/level-two-material";
import { buildLevelTwoMaterialView } from "@/helpers/game/level-two-material";
import { gradeWarmup } from "@/helpers/game/warmup";
import { levelTwoMaterialSchema } from "@/lib/validation/level-two-material";
import { companyMaterial } from "./support/level-two-material";

const RIGHT = { "n2-request": "investigate", "n2-question": "usage", "n2-diagnosis": "grounded" };

describe("level two company material", () => {
  it("keeps the situation and option ids of the generic warmup, so grading never depends on the wording", () => {
    const view = buildLevelTwoMaterialView(companyMaterial);
    expect(view.source).toBe("company");
    expect(view.questions.map(({ id }) => id)).toEqual(WARMUPS[2].map(({ id }) => id));
    for (const [index, question] of view.questions.entries()) {
      expect(question.prompt).toBe(WARMUPS[2][index].prompt);
      expect(question.options.map(({ id }) => id)).toEqual(WARMUPS[2][index].options.map(({ id }) => id));
    }
  });

  it("uses the company wording for the situations and their options", () => {
    const [request, question, diagnosis] = buildLevelTwoMaterialView(companyMaterial).questions;
    expect(request.leadQuote).toBe(companyMaterial.situations.request.leadQuote);
    expect(question.situation).toBe(companyMaterial.situations.question.situation);
    expect(diagnosis.options.find(({ id }) => id === "invented")?.label).toBe(companyMaterial.situations.diagnosis.options.invented);
  });

  it("grades company material by the fixed role of each option", () => {
    expect(gradeWarmup(2, RIGHT)).toEqual({ complete: true, incorrectIds: [] });
    expect(gradeWarmup(2, { ...RIGHT, "n2-question": "confirm" }).incorrectIds).toEqual(["n2-question"]);
  });

  it("falls back to the generic situations when there is no company material", () => {
    expect(buildLevelTwoMaterialView(null)).toEqual({ levelId: 2, source: "generic", questions: WARMUPS[2] });
  });

  it("keeps the generic warmup and its answers on the same fixed roles", () => {
    expect(WARMUPS[2].map(({ id }) => id)).toEqual(Object.values(LEVEL_TWO_SITUATION_IDS));
    for (const question of WARMUPS[2]) {
      const slot = Object.entries(LEVEL_TWO_SITUATION_IDS).find(([, id]) => id === question.id)![0] as keyof typeof LEVEL_TWO_OPTION_IDS;
      expect(question.options.map(({ id }) => id)).toEqual([...LEVEL_TWO_OPTION_IDS[slot]]);
      expect(LEVEL_TWO_OPTION_IDS[slot]).toContain(WARMUP_ANSWERS[2][question.id].answer);
    }
  });

  it("accepts the material with exactly the roles of each situation", () => {
    expect(levelTwoMaterialSchema.safeParse(companyMaterial).success).toBe(true);
  });

  it("rejects material that drops, adds or renames a role", () => {
    const { invented, ...withoutRole } = companyMaterial.situations.diagnosis.options;
    expect(levelTwoMaterialSchema.safeParse({ ...companyMaterial, situations: { ...companyMaterial.situations, diagnosis: { ...companyMaterial.situations.diagnosis, options: withoutRole } } }).success).toBe(false);
    expect(levelTwoMaterialSchema.safeParse({ ...companyMaterial, situations: { ...companyMaterial.situations, diagnosis: { ...companyMaterial.situations.diagnosis, options: { ...companyMaterial.situations.diagnosis.options, invented, extra: "Outra." } } } }).success).toBe(false);
    expect(levelTwoMaterialSchema.safeParse({ ...companyMaterial, situations: { ...companyMaterial.situations, question: { ...companyMaterial.situations.question, options: { usage: "Como você usa?", confirm: "Certo?", other: "Outra opção." } } } }).success).toBe(false);
  });

  const withOption = (slot: "question" | "diagnosis", id: string, label: string) => levelTwoMaterialSchema.safeParse({ ...companyMaterial, situations: { ...companyMaterial.situations,
    [slot]: { ...companyMaterial.situations[slot], options: { ...companyMaterial.situations[slot].options, [id]: label } } } }).success;
  it("rejects a right diagnosis the game itself would refuse: no conclusion, or fewer than two facts of the lead", () => {
    expect(withOption("diagnosis", "grounded", "Os jogos travam em cenas com muita coisa e ele já tentou baixar a qualidade.")).toBe(false);
    expect(withOption("diagnosis", "grounded", "Ele precisa de mais desempenho gráfico, porque os jogos travam.")).toBe(false);
  });
  it("rejects a diagnosis option that does not say what the lead needs, because its form alone would give the answer", () => {
    expect(withOption("diagnosis", "grounded", "Desempenho gráfico: os jogos travam em cenas pesadas e ele já tentou baixar a qualidade.")).toBe(false);
    expect(withOption("diagnosis", "invented", "O computador dele esquenta muito nos jogos.")).toBe(false);
  });
  it("rejects a wrong diagnosis that gives itself away by saying the lead never told it", () => {
    expect(withOption("diagnosis", "invented", "Ele precisa de mais desempenho gráfico, apesar de nunca ter mencionado o orçamento.")).toBe(false);
    expect(withOption("diagnosis", "invented", "Ele precisa de mais desempenho gráfico, embora não tenha dito o motivo.")).toBe(false);
    expect(withOption("diagnosis", "invented", "Ele precisa de mais desempenho gráfico porque o processador esquenta, mesmo sem evidência.")).toBe(false);
    expect(withOption("diagnosis", "invented", "Ele precisa de um computador que rode sem falhas porque a equipe cresceu.")).toBe(true);
  });
  it("rejects a question situation with an option that is not a question or a right answer that is not open", () => {
    expect(withOption("question", "confirm", "Entendido, vou verificar as opções.")).toBe(false);
    expect(withOption("question", "usage", "Com que frequência você joga?")).toBe(false);
    expect(withOption("question", "usage", "Você joga todo dia?")).toBe(false);
  });
  it("rejects dashes and text longer than the card can hold", () => {
    const withSituation = (situation: string) => levelTwoMaterialSchema.safeParse({ ...companyMaterial, situations: { ...companyMaterial.situations, request: { ...companyMaterial.situations.request, situation } } }).success;
    expect(withSituation("O lead pediu o preço.")).toBe(true);
    expect(withSituation("O lead pediu — o preço.")).toBe(false);
    expect(withSituation("a".repeat(201))).toBe(false);
  });
});
