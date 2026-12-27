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
    expect(question.leadQuote).toBe(companyMaterial.situations.question.leadQuote);
    expect(diagnosis.situation).toBe(WARMUPS[2][2].situation);
    expect(question.sameLeadAs).toBe(request.id);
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

  const { situations } = companyMaterial;
  type Slot = keyof typeof situations;
  const withSlot = (slot: Slot, over: { leadQuote?: string; options?: Record<string, string> }) => levelTwoMaterialSchema.safeParse({ ...companyMaterial, situations: { ...situations,
    [slot]: { ...situations[slot], ...over, options: { ...situations[slot].options, ...over.options } } } }).success;
  const need = "Entendi. Você precisa de um computador para edição pesada";

  // What the owner of the product read on 2026-12-27.
  it("rejects a reply about a problem the lead has not told", () => {
    expect(withSlot("request", { leadQuote: "Preciso de um computador gamer para rodar meus jogos.", options: { investigate: "Como esses travamentos aparecem no seu dia a dia?" } })).toBe(false);
    expect(withSlot("request", { leadQuote: "Meu computador trava muito quando eu jogo." })).toBe(false);
    expect(withSlot("question", { leadQuote: "Meu computador trava muito quando eu jogo." })).toBe(false);
  });
  it("rejects a request that already says what it is for, because the right reply asks that", () => {
    expect(withSlot("request", { leadQuote: "Vocês vendem computador para edição de vídeo?" })).toBe(false);
    expect(withSlot("request", { leadQuote: "Oi! Vocês têm notebook para vender?" })).toBe(true);
  });
  // "Trava quando abre arquivos grandes", and the right reply spoke of a Photoshop that only the card before had named.
  it("rejects a card that only makes sense with the one before", () => {
    expect(withSlot("diagnosis", { leadQuote: "Fecha sozinho no meio da edição. Ontem perdi uma hora de trabalho." })).toBe(false);
    expect(withSlot("diagnosis", { options: { grounded: "Entendi. Para o Photoshop não fechar sozinho, você precisa de um computador para edição pesada." } })).toBe(false);
    expect(withSlot("question", { options: { usage: "O Photoshop pesa mesmo. O que está acontecendo com o seu computador?" } })).toBe(false);
    expect(withSlot("question", { leadQuote: "É para editar vídeo no Premiere o dia todo." })).toBe(false);
  });
  it("rejects a conversation about what the lead has already tried or expects", () => {
    expect(withSlot("diagnosis", { leadQuote: "Meu PC trava nos jogos e já limpei o cooler, mas não resolveu." })).toBe(false);
    expect(withSlot("question", { options: { usage: "O que você já tentou fazer para resolver?" } })).toBe(false);
    expect(withSlot("question", { options: { usage: "O que você espera resolver?" } })).toBe(false);
  });

  it("rejects a right diagnosis the game itself would refuse: no conclusion, or fewer than two facts of the lead", () => {
    expect(withSlot("diagnosis", { options: { grounded: "Entendi. Você usa o Premiere o dia todo, e ontem perdeu uma hora de trabalho." } })).toBe(false);
    expect(withSlot("diagnosis", { options: { grounded: `${need}.` } })).toBe(false);
  });
  it("rejects a note about the lead: the three situations are messages of the same conversation", () => {
    expect(withSlot("diagnosis", { options: { grounded: "O lead precisa de um computador para edição pesada: usa o Premiere o dia todo, e ontem perdeu uma hora de trabalho." } })).toBe(false);
  });
  it("rejects a wrong diagnosis that is as good as the right one, or that says another need", () => {
    expect(withSlot("diagnosis", { options: { conclusion: `${need}, porque ontem perdeu uma hora de trabalho no Premiere.` } })).toBe(false);
    expect(withSlot("diagnosis", { options: { invented: "Entendi. Você precisa de um monitor maior, porque o seu queimou." } })).toBe(false);
  });
  it("rejects an invented fact that is about what the lead has just told, or there would be two right answers", () => {
    expect(withSlot("diagnosis", { options: { invented: "Entendi. Como você trabalha com vídeos pesados, você precisa de um computador para edição pesada." } })).toBe(false);
  });
  it("rejects a wrong diagnosis that gives itself away by saying the lead never told it", () => {
    expect(withSlot("diagnosis", { options: { invented: `${need}, apesar de nunca ter mencionado o orçamento.` } })).toBe(false);
    expect(withSlot("diagnosis", { options: { invented: `${need}, embora não tenha dito o motivo.` } })).toBe(false);
    expect(withSlot("diagnosis", { options: { invented: `${need}, porque a equipe dele cresceu.` } })).toBe(true);
  });
  it("rejects a question situation with an option that is not a question or a right answer that is not open", () => {
    expect(withSlot("question", { options: { confirm: "Entendido, vou verificar as opções." } })).toBe(false);
    expect(withSlot("question", { options: { usage: "Você edita todo dia?" } })).toBe(false);
    expect(withSlot("question", { options: { confirm: "Então você precisa de um mais potente, né? Pode ser?" } })).toBe(false);
    expect(withSlot("request", { options: { investigate: "Temos sim! Me conta para que você vai usar." } })).toBe(false);
  });
  it("rejects dashes and text longer than the card can hold", () => {
    expect(withSlot("request", { leadQuote: "Oi! Vocês têm monitor?" })).toBe(true);
    expect(withSlot("request", { leadQuote: "Oi — vocês têm monitor?" })).toBe(false);
    expect(withSlot("request", { leadQuote: "a".repeat(161) })).toBe(false);
  });
});
