import { describe, expect, it } from "vitest";
import { evaluateLevelEvidence } from "@/helpers/game/evidence";
import { revealedIcpFacts, validatedDisclosureFactIds } from "@/helpers/game/icp-evidence";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { demoTenantConfig } from "@/constants/demo";
import type { IcpCriteria } from "@/types/domain";
import type { AssessmentEvidence, IcpCriterionRef, IcpScenarioFacts, LevelOneIntents, PedagogyScenario } from "@/types/pedagogy";

const criteria: IcpCriteria = { segments: ["B2B"], size: { label: "pessoas em vendas", minimum: 10 }, redFlags: ["a", "b"] };

function buildScenario(icp: Partial<IcpScenarioFacts> = {}, custom: IcpCriteria = criteria) {
  const base = createPedagogyScenario({ seed: "icp", levelId: 1, phase: "simulation",
    tenantConfig: { ...demoTenantConfig, icpCriteria: custom }, createdAt: "2026-09-07T12:00:00Z", contact: { name: "Ana", role: "Head" } });
  return { ...base, icp: { ...base.icp!, ...icp } } as PedagogyScenario & { icp: IcpScenarioFacts };
}
const intents = (patch: Partial<LevelOneIntents> = {}): LevelOneIntents =>
  ({ asked: [], decision: "none", reason: "none", respectful: true, ...patch });

type TestTurn = Partial<LevelOneIntents> & { disclosedFactIds?: string[] };
function run(scenario: PedagogyScenario, turns: TestTurn[]) {
  let previousEvidence: AssessmentEvidence[] = [];
  const results = turns.map((patch, index) => {
    const { disclosedFactIds, ...intentPatch } = patch;
    const result = evaluateLevelEvidence({ levelId: 1, scenario, previousEvidence, sourceTurnId: `t${index}`, message: "x", intents: intents(intentPatch), disclosedFactIds });
    previousEvidence = result.evidence;
    return result;
  });
  return { results, last: results.at(-1)!, observedIds: (index: number) => results[index].evidence.filter((item) => item.kind === "observed").map((item) => item.criterionId) };
}

describe("regras do nível 1 sobre intenções", () => {
  it("mantém coerente a red flag de revenda com o segmento do lead", () => {
    const resaleCriteria = { segments: ["B2B", "B2C"], size: null,
      redFlags: ["Revenda ou distribuidor buscando preço de atacado"] } as IcpCriteria;
    const bossScenario = (seed: string, icpCriteria: IcpCriteria) => createPedagogyScenario({ seed, levelId: 1,
      phase: "boss", tenantConfig: { ...demoTenantConfig, icpCriteria }, createdAt: "2026-09-07T12:00:00Z",
      contact: { name: "Ana", role: "Head" } });
    const scenarios = Array.from({ length: 50 }, (_, index) => bossScenario(`resale-${index}`, resaleCriteria));
    const resellerFailures = scenarios.filter((scenario) => scenario.icp?.failing === "redFlag:0");
    expect(resellerFailures.length).toBeGreaterThan(0);
    expect(resellerFailures.every((scenario) => scenario.icp?.segment === "B2B")).toBe(true);

    const b2cOnly = bossScenario("b2c-resale", { ...resaleCriteria, segments: ["B2C"] });
    expect(b2cOnly.icp?.failing).not.toBe("redFlag:0");
  });

  it("segmento perguntado revela o fato sem criar evidência", () => {
    const { last, observedIds } = run(buildScenario(), [{ asked: ["segment"] }]);
    expect(observedIds(0)).not.toContain("n1.segment-confirmed");
    expect(last.failureCodes).toContain("missing:n1.segment-confirmed");
    expect(last.revealedFactIds).toContain("customer-segment");
    expect(last.reply).toBe("");
  });
  it("red flags só contam como verificadas depois de todas respondidas", () => {
    const { observedIds } = run(buildScenario(), [
      { asked: ["redFlag:0"], disclosedFactIds: ["red-flag:0"] },
      { asked: ["redFlag:1"], disclosedFactIds: ["red-flag:1"] },
    ]);
    expect(observedIds(0)).not.toContain("n1.redflags-checked");
    expect(observedIds(1)).toContain("n1.redflags-checked");
  });
  it("critérios inaplicáveis são observados no primeiro turno", () => {
    const scenario = buildScenario({ size: null }, { segments: ["B2B"], size: null, redFlags: [] });
    const { observedIds } = run(scenario, [{}]);
    expect(observedIds(0)).toEqual(expect.arrayContaining(["n1.size-confirmed", "n1.redflags-checked"]));
  });
  it("lead dentro do ICP, tudo verificado e avanço respeitoso conclui", () => {
    const asked: IcpCriterionRef[] = ["segment", "size", "redFlag:0", "redFlag:1"];
    const disclosedFactIds = ["customer-segment", "sales-team-size", "red-flag:0", "red-flag:1"];
    const { results } = run(buildScenario({ failing: null }), [{ asked, disclosedFactIds }, { decision: "advance" }]);
    expect(results[0].completed).toBe(false);
    expect(results[1].completed).toBe(true);
  });
  it("desqualificar pelo critério reprovado já verificado conclui sem os demais", () => {
    const scenario = buildScenario({ failing: "size", size: 4 });
    const { results } = run(scenario, [{ asked: ["size"], disclosedFactIds: ["sales-team-size"] }, { decision: "disqualify", reason: "size" }]);
    expect(results[1].completed).toBe(true);
    expect(results[1].failureCodes).toEqual([]);
  });
  it("desqualificar sem ter verificado o critério é violação", () => {
    const { last } = run(buildScenario({ failing: "size", size: 4 }), [{ decision: "disqualify", reason: "size" }]);
    expect(last.failureCodes).toContain("violated:fit-decision");
    expect(last.completed).toBe(false);
  });
  it("avançar com lead fora do ICP é violação; decisão correta sem respeito é confronto", () => {
    const scenario = buildScenario({ failing: "size", size: 4 });
    const checkedSize = { asked: ["size"] as IcpCriterionRef[], disclosedFactIds: ["sales-team-size"] };
    expect(run(scenario, [checkedSize, { decision: "advance" }]).last.failureCodes).toContain("violated:fit-decision");
    const rude = run(scenario, [checkedSize, { decision: "disqualify", reason: "size", respectful: false }]).last;
    expect(rude.failureCodes).toContain("violated:confrontation");
    expect(rude.completed).toBe(false);
  });
  it("referência inválida do classificador é ignorada", () => {
    const { last } = run(buildScenario(), [{ asked: ["redFlag:5" as IcpCriterionRef] }]);
    expect(last.revealedFactIds.filter((id) => id.startsWith("red-flag:"))).toEqual([]);
  });
  it("revealedIcpFacts devolve só os fatos revelados", () => {
    const scenario = buildScenario({ failing: "redFlag:1", size: 25, segment: "B2B" });
    expect(revealedIcpFacts(scenario, [])).toEqual({ redFlags: [] });
    expect(revealedIcpFacts(scenario, ["customer-segment", "sales-team-size", "red-flag:0", "red-flag:1"])).toEqual({
      segment: { factId: "customer-segment", value: "B2B" },
      size: { factId: "sales-team-size", label: "pessoas em vendas", value: 25 },
      redFlags: [{ factId: "red-flag:0", text: "a", present: false }, { factId: "red-flag:1", text: "b", present: true }] });
  });

  it("reconhece uso interno como negação da red flag de revenda", () => {
    const scenario = buildScenario({ failing: null }, { segments: ["B2B"], size: null,
      redFlags: ["Revenda ou distribuidor buscando preço de atacado"] });
    const quote = "Uso interno. A gente usa nas estações de trabalho dos engenheiros.";
    expect(validatedDisclosureFactIds({ scenario, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "denied", quote }], leadReplyText: quote })).toEqual(["red-flag:0"]);
  });

  it("reconhece compra para uso pessoal como negação da red flag de revenda", () => {
    const scenario = buildScenario({ segment: "B2C", failing: null }, { segments: ["B2C"], size: null,
      redFlags: ["Revenda ou distribuidor buscando preço de atacado"] });
    const quote = "É para uso pessoal, sou consumidor final.";
    expect(validatedDisclosureFactIds({ scenario, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "denied", quote }], leadReplyText: quote })).toEqual(["red-flag:0"]);
  });

  it("mantém orçamento sem valor concreto pendente", () => {
    const scenario = buildScenario({ failing: null }, { segments: ["B2C"], size: null,
      redFlags: ["Orçamento abaixo de R$ 800 por máquina"] });
    const quote = "Não tenho um teto fixo definido ainda; estou avaliando o custo-benefício.";
    expect(validatedDisclosureFactIds({ scenario, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "denied", quote }], leadReplyText: quote })).toEqual([]);
  });

  it("compara um valor de orçamento concreto com o limite cadastrado", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const allowed = buildScenario({ failing: null }, criteria);
    const deniedQuote = "Posso investir R$ 1.200 por máquina.";
    expect(validatedDisclosureFactIds({ scenario: allowed, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "denied", quote: deniedQuote }], leadReplyText: deniedQuote })).toEqual(["red-flag:0"]);

    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    const confirmedQuote = "Meu orçamento é de R$ 600 por máquina.";
    expect(validatedDisclosureFactIds({ scenario: failing, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "confirmed", quote: confirmedQuote }], leadReplyText: confirmedQuote })).toEqual(["red-flag:0"]);
  });

  it("exige um prazo concreto para confirmar uma red flag de entrega", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Precisa de entrega em menos de 48 horas"] } as IcpCriteria;
    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    const vagueQuote = "Preciso receber logo, é urgente.";
    expect(validatedDisclosureFactIds({ scenario: failing, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "confirmed", quote: vagueQuote }], leadReplyText: vagueQuote })).toEqual([]);

    const concreteQuote = "Preciso receber em 24 horas.";
    expect(validatedDisclosureFactIds({ scenario: failing, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "confirmed", quote: concreteQuote }], leadReplyText: concreteQuote })).toEqual(["red-flag:0"]);
  });

  it("aceita negação clara de urgência para a red flag de entrega", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Precisa de entrega em menos de 48 horas"] } as IcpCriteria;
    const scenario = buildScenario({ failing: null }, criteria);
    const quote = "Não tenho pressa, pode ser no prazo normal de vocês.";
    expect(validatedDisclosureFactIds({ scenario, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "denied", quote }], leadReplyText: quote })).toEqual(["red-flag:0"]);
  });
});
