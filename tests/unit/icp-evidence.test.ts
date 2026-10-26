import { describe, expect, it } from "vitest";
import { evaluateLevelEvidence } from "@/helpers/game/evidence";
import { revealedIcpFacts } from "@/helpers/game/icp-evidence";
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

function run(scenario: PedagogyScenario, turns: Array<Partial<LevelOneIntents>>) {
  let previousEvidence: AssessmentEvidence[] = [];
  const results = turns.map((patch, index) => {
    const result = evaluateLevelEvidence({ levelId: 1, scenario, previousEvidence, sourceTurnId: `t${index}`, message: "x", intents: intents(patch) });
    previousEvidence = result.evidence;
    return result;
  });
  return { results, last: results.at(-1)!, observedIds: (index: number) => results[index].evidence.filter((item) => item.kind === "observed").map((item) => item.criterionId) };
}

describe("regras do nível 1 sobre intenções", () => {
  it("segmento perguntado é observado e revela o fato", () => {
    const { last, observedIds } = run(buildScenario(), [{ asked: ["segment"] }]);
    expect(observedIds(0)).toContain("n1.segment-confirmed");
    expect(last.revealedFactIds).toContain("customer-segment");
    expect(last.reply).toBe("");
  });
  it("red flags só contam como verificadas depois de todas perguntadas", () => {
    const { observedIds } = run(buildScenario(), [{ asked: ["redFlag:0"] }, { asked: ["redFlag:1"] }]);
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
    const { results } = run(buildScenario({ failing: null }), [{ asked }, { decision: "advance" }]);
    expect(results[0].completed).toBe(false);
    expect(results[1].completed).toBe(true);
  });
  it("desqualificar pelo critério reprovado já verificado conclui sem os demais", () => {
    const scenario = buildScenario({ failing: "size", size: 4 });
    const { results } = run(scenario, [{ asked: ["size"] }, { decision: "disqualify", reason: "size" }]);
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
    expect(run(scenario, [{ asked: ["size"] }, { decision: "advance" }]).last.failureCodes).toContain("violated:fit-decision");
    const rude = run(scenario, [{ asked: ["size"] }, { decision: "disqualify", reason: "size", respectful: false }]).last;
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
      segment: "B2B", size: { label: "pessoas em vendas", value: 25 },
      redFlags: [{ text: "a", present: false }, { text: "b", present: true }] });
  });
});
