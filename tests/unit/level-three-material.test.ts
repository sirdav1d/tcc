import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { LEVEL_THREE_OPTION_IDS, LEVEL_THREE_SITUATION_IDS } from "@/constants/level-three-material";
import { WARMUPS } from "@/constants/warmups";
import { WARMUP_ANSWERS } from "@/constants/warmup-answers";
import { buildLevelThreeMaterialView } from "@/helpers/game/level-two-material";
import { gradeWarmup } from "@/helpers/game/warmup";
import { levelThreeMaterialSchema } from "@/lib/validation/level-two-material";
import type { LevelThreeMaterialContent } from "@/types/level-two-material";
import { buildAdminActor } from "./support/actors";
import { companyMaterial } from "./support/level-two-material";
import { companyLevelThreeMaterial } from "./support/level-three-material";

const mocks = vi.hoisted(() => ({
  actor: vi.fn(), read: vi.fn(), readMaterial: vi.fn(), saveMaterial: vi.fn(), generateTwo: vi.fn(), generateThree: vi.fn(),
}));
vi.mock("@/lib/auth/action-guard", async (original) => ({ ...await original<typeof import("@/lib/auth/action-guard")>(), requireActionActor: mocks.actor }));
vi.mock("@/lib/supabase/read-store", () => ({ getTenantConfig: mocks.read }));
vi.mock("@/lib/supabase/level-two-material-store", () => ({ readLevelTwoMaterial: mocks.readMaterial, saveLevelTwoMaterial: mocks.saveMaterial }));
vi.mock("@/lib/ai/level-two-material", () => ({ generateLevelTwoMaterial: mocks.generateTwo, generateLevelThreeMaterial: mocks.generateThree }));

const RIGHT = { "n3-welcome": "acknowledge", "n3-reason": "open", "n3-answer": "solves" };
const config = { ...demoTenantConfig, updatedAt: "2026-12-20T10:00:00.000Z" };
const withAnswer = (options: Record<string, string>, conditions = companyLevelThreeMaterial.situations.answer.conditions) => levelThreeMaterialSchema.safeParse({ ...companyLevelThreeMaterial, situations: { ...companyLevelThreeMaterial.situations, answer: { ...companyLevelThreeMaterial.situations.answer, conditions, options } } }).success;
const withReason = (options: Record<string, string>) => levelThreeMaterialSchema.safeParse({ ...companyLevelThreeMaterial, situations: { ...companyLevelThreeMaterial.situations, reason: { ...companyLevelThreeMaterial.situations.reason, options } } }).success;
const { solves, unrelated, unlisted } = companyLevelThreeMaterial.situations.answer.options;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.actor.mockResolvedValue({ ...buildAdminActor(), demoMode: false });
  mocks.read.mockResolvedValue(config);
  mocks.readMaterial.mockResolvedValue(null);
  mocks.generateTwo.mockResolvedValue({ ok: true, content: companyMaterial });
  mocks.generateThree.mockResolvedValue({ ok: true, content: companyLevelThreeMaterial });
  mocks.saveMaterial.mockResolvedValue(undefined);
});

describe("level three company material", () => {
  it("keeps the situation and option ids of the generic warmup, with the same roles in each", () => {
    const view = buildLevelThreeMaterialView(companyLevelThreeMaterial);
    expect(view).toMatchObject({ levelId: 3, source: "company" });
    expect(view.questions.map(({ id }) => id)).toEqual(WARMUPS[3].map(({ id }) => id));
    for (const [index, question] of view.questions.entries()) {
      expect(question.prompt).toBe(WARMUPS[3][index].prompt);
      expect(question.options.map(({ id }) => id)).toEqual(WARMUPS[3][index].options.map(({ id }) => id));
    }
  });

  it("composes the answer situation from the two conditions the company lists", () => {
    const answer = buildLevelThreeMaterialView(companyLevelThreeMaterial).questions[2];
    const [first, second] = companyLevelThreeMaterial.situations.answer.conditions;
    expect(answer.situation).toContain(first);
    expect(answer.situation.toLowerCase()).toContain(second.toLowerCase());
  });

  it("grades by the fixed role of each option, whatever the company wording says", () => {
    expect(gradeWarmup(3, RIGHT)).toEqual({ complete: true, incorrectIds: [] });
    expect(buildLevelThreeMaterialView(companyLevelThreeMaterial).questions[1].options.find(({ id }) => id === "open")?.label).toBe(companyLevelThreeMaterial.situations.reason.options.open);
    expect(gradeWarmup(3, { ...RIGHT, "n3-reason": "discount" }).incorrectIds).toEqual(["n3-reason"]);
  });

  it("keeps one explanation for each generic warmup question, and its right answer is one of the fixed roles", () => {
    expect(WARMUPS[3].map(({ id }) => id)).toEqual(Object.keys(WARMUP_ANSWERS[3]));
    const slots = Object.keys(LEVEL_THREE_SITUATION_IDS) as (keyof typeof LEVEL_THREE_SITUATION_IDS)[];
    for (const [index, question] of WARMUPS[3].entries()) {
      const slot = slots[index];
      expect(question.id).toBe(LEVEL_THREE_SITUATION_IDS[slot]);
      expect(question.options.map(({ id }) => id)).toEqual([...LEVEL_THREE_OPTION_IDS[slot]]);
      expect(LEVEL_THREE_OPTION_IDS[slot]).toContain(WARMUP_ANSWERS[3][question.id].answer);
    }
  });

  it("accepts the company material and the generic texts with the same rules", () => {
    expect(levelThreeMaterialSchema.safeParse(companyLevelThreeMaterial).success).toBe(true);
    const [welcome, reason, answer] = WARMUPS[3];
    const generic: LevelThreeMaterialContent = {
      objection: "Preço",
      story: "Um cliente que ficou sem atendimento depois de uma compra.",
      situations: {
        welcome: { leadQuote: welcome.leadQuote!, options: Object.fromEntries(welcome.options.map(({ id, label }) => [id, label])) },
        reason: { leadQuote: reason.leadQuote!, options: Object.fromEntries(reason.options.map(({ id, label }) => [id, label])) },
        answer: {
          leadQuote: answer.leadQuote!,
          conditions: ["Atendimento com resposta no mesmo dia", "Parcelamento em até 10 vezes sem juros"],
          options: Object.fromEntries(answer.options.map(({ id, label }) => [id, label])),
        },
      },
    };
    expect(levelThreeMaterialSchema.safeParse(generic).success).toBe(true);
  });

  it("shows the scene of the server in the first two moments, and ends every line as a sentence", () => {
    const { welcome } = companyLevelThreeMaterial.situations;
    const [first, second] = buildLevelThreeMaterialView({ ...companyLevelThreeMaterial, situations: { ...companyLevelThreeMaterial.situations, welcome: { ...welcome, leadQuote: "Achei caro" } } }).questions;
    expect(first).toMatchObject({ leadQuote: "Achei caro.", situation: WARMUPS[3][0].situation });
    expect(second.situation).toBe(WARMUPS[3][1].situation);
  });

  it.each(["Entendo que o valor esteja alto, o que você achou caro?", "Entendo seu receio. Pode me contar mais?", "Compreendo a sua preocupação com o preço."])("refuses a line nobody would send on WhatsApp: %s", (acknowledge) => {
    const { situations } = companyLevelThreeMaterial;
    const withAcknowledge = (text: string) => levelThreeMaterialSchema.safeParse({ ...companyLevelThreeMaterial, situations: { ...situations, welcome: { ...situations.welcome, options: { ...situations.welcome.options, acknowledge: text } } } }).success;
    expect(withAcknowledge(acknowledge)).toBe(false);
    expect(withAcknowledge("Poxa, é bastante mesmo. Você esperava pagar quanto?")).toBe(true);
  });

  it("refuses an option that is only the name of the condition, because nobody answers like that", () => {
    const [first, second] = companyLevelThreeMaterial.situations.answer.conditions;
    expect(withAnswer({ solves: `${first}.`, unrelated, unlisted })).toBe(false);
    expect(withAnswer({ solves, unrelated: second, unlisted })).toBe(false);
  });

  it("refuses an answer situation with one condition instead of throwing", () => {
    expect(withAnswer({ solves, unrelated, unlisted }, ["Parcelamento em até 12 vezes sem juros"])).toBe(false);
  });

  it("refuses a situation whose right answer does not cite one of the two conditions", () => {
    expect(withAnswer({ solves: "Uma visita do diretor à sua sede no mês que vem.", unrelated, unlisted })).toBe(false);
  });

  it("refuses a situation whose invented option cites one of the two conditions", () => {
    expect(withAnswer({ solves, unrelated, unlisted: "Treinamento da equipe em outra cidade, sem custo." })).toBe(false);
  });

  it("refuses a situation whose wrong-but-related option cites the condition that solves the reason", () => {
    expect(withAnswer({ solves, unrelated: "Treinamento da equipe depois do primeiro mês.", unlisted })).toBe(false);
  });

  it("accepts natural wording: each option repeats the distinctive words of its own condition only", () => {
    expect(withAnswer({ solves, unrelated: "Parcelamento em até 12 vezes sem juros, para a equipe caber no caixa.", unlisted: "Um mês de teste grátis para a sua equipe." })).toBe(true);
    const conditions = ["Suporte incluído no contrato", "Contrato sem multa de saída"];
    expect(withAnswer({ solves: "Suporte incluído na implantação, para a equipe não travar.", unrelated: "Contrato sem multa de saída, para sair quando quiser.", unlisted: "Uma visita mensal do gerente à sua sede." }, conditions)).toBe(true);
  });

  it("refuses two conditions about paying, because both would answer a lead who finds it expensive", () => {
    const options = { solves: "Posso parcelar em até 12 vezes sem juros.", unrelated: "Temos desconto para pagamento à vista.", unlisted: "A garantia cobre qualquer defeito por um ano." };
    expect(withAnswer(options, ["Parcelamento em até 12 vezes sem juros", "Desconto para pagamento à vista"])).toBe(false);
  });

  it("accepts two conditions of a company that sells payment machines, because naming the product is not a way of paying", () => {
    const options = { solves: "A maquininha chega na sua loja em 2 dias.", unrelated: "Se der falha, o suporte atende 24 horas.", unlisted: "Uma visita do diretor à sua sede." };
    expect(withAnswer(options, ["Maquininha de pagamento entregue em 2 dias", "Suporte 24 horas para falha no pagamento"])).toBe(true);
  });

  it("refuses a condition that has no word of its own, because an option could not cite it", () => {
    expect(withAnswer({ solves: "Suporte da equipe no dia a dia.", unrelated: "Suporte da empresa no dia a dia.", unlisted: "Uma visita do diretor." }, ["Suporte da equipe", "Suporte da empresa"])).toBe(false);
  });

  it("refuses a reason situation whose right option is not an open question", () => {
    const { features, discount } = companyLevelThreeMaterial.situations.reason.options;
    expect(withReason({ features, discount, open: "Você já conhece a nossa linha nova?" })).toBe(false);
    expect(withReason({ features, discount, open: "O que mais pesa na sua decisão além do valor?" })).toBe(true);
  });

  it("lets the seller react before the open question, as people do", () => {
    const { features, discount } = companyLevelThreeMaterial.situations.reason.options;
    expect(withReason({ features, discount, open: "Poxa, o que aconteceu da outra vez?" })).toBe(true);
    expect(withReason({ features, discount, open: "Entendi. E como foi isso para você?" })).toBe(true);
    expect(withReason({ features, discount, open: "Poxa, você já teve problema?" })).toBe(false);
  });

  it("refuses a reason situation whose right option is a statement that starts like a question", () => {
    const { features, discount } = companyLevelThreeMaterial.situations.reason.options;
    expect(withReason({ features, discount, open: "Como o preço pesa, faço um desconto agora mesmo." })).toBe(false);
  });

  it("refuses a reason situation whose other options are statements, so the form would give the answer away", () => {
    const { open, discount } = companyLevelThreeMaterial.situations.reason.options;
    expect(withReason({ features: "Repito tudo o que está incluído no preço.", discount, open })).toBe(false);
  });
});

describe("loadLevelTwoMaterialAction for level three", () => {
  it("generates and stores the level three material without reading or replacing the level two one", async () => {
    mocks.readMaterial.mockImplementation(async (_tenant: string, levelId: number) => levelId === 2 ? { configVersion: config.updatedAt, content: companyMaterial } : null);
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    expect(await loadLevelTwoMaterialAction(2)).toMatchObject({ levelId: 2, source: "company" });
    expect(mocks.generateTwo).not.toHaveBeenCalled();
    const view = await loadLevelTwoMaterialAction(3);
    expect(view).toMatchObject({ levelId: 3, source: "company", questions: buildLevelThreeMaterialView(companyLevelThreeMaterial).questions });
    expect(mocks.readMaterial).toHaveBeenLastCalledWith(buildAdminActor().tenant.id, 3);
    expect(mocks.generateThree).toHaveBeenCalledTimes(1);
    expect(mocks.saveMaterial).toHaveBeenCalledWith({ tenantId: buildAdminActor().tenant.id, levelId: 3, configVersion: config.updatedAt, content: companyLevelThreeMaterial });
  });

  it("reuses the stored level three material while the company context has the same version", async () => {
    mocks.readMaterial.mockResolvedValue({ configVersion: config.updatedAt, content: companyLevelThreeMaterial });
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    expect(await loadLevelTwoMaterialAction(3)).toMatchObject({ levelId: 3, source: "company", questions: buildLevelThreeMaterialView(companyLevelThreeMaterial).questions });
    expect(mocks.generateThree).not.toHaveBeenCalled();
    expect(mocks.saveMaterial).not.toHaveBeenCalled();
  });

  it("generates again when the company context changed after the level three material was stored", async () => {
    mocks.readMaterial.mockResolvedValue({ configVersion: "2026-12-01T10:00:00.000Z", content: companyLevelThreeMaterial });
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    await loadLevelTwoMaterialAction(3);
    expect(mocks.generateThree).toHaveBeenCalledTimes(1);
    expect(mocks.saveMaterial).toHaveBeenCalledWith(expect.objectContaining({ levelId: 3, configVersion: config.updatedAt }));
  });

  it("shows the generic level three situations and stores nothing when generation fails", async () => {
    mocks.generateThree.mockResolvedValue({ ok: false });
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    const view = await loadLevelTwoMaterialAction(3);
    expect(view).toEqual({ levelId: 3, source: "generic", questions: WARMUPS[3] });
    expect(mocks.saveMaterial).not.toHaveBeenCalled();
  });
});
