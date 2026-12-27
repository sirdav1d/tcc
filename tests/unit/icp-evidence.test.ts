import { describe, expect, it } from "vitest";
import { evaluateLevelEvidence } from "@/helpers/game/evidence";
import { purchaseUseAnswers, revealedIcpFacts, validatedDisclosureFactIds, withCurrentReplyQuote } from "@/helpers/game/icp-evidence";
import { createPedagogyScenario, drawLeadMismatch } from "@/helpers/game/scenarios";
import { demoTenantConfig } from "@/constants/demo";
import type { IcpCriteria } from "@/types/domain";
import type { AssessmentEvidence, IcpCriterionRef, IcpScenarioFacts, LevelOneDecision, LevelOneIntents, PedagogyScenario } from "@/types/pedagogy";

const criteria: IcpCriteria = { segments: ["B2B"], size: { label: "pessoas em vendas", minimum: 10 }, redFlags: ["a", "b"] };

function buildScenario(icp: Partial<IcpScenarioFacts> = {}, custom: IcpCriteria = criteria) {
  const base = createPedagogyScenario({ seed: "icp", levelId: 1, phase: "simulation",
    tenantConfig: { ...demoTenantConfig, icpCriteria: custom }, contact: { name: "Ana", role: "Head" } });
  return { ...base, icp: { ...base.icp!, ...icp } } as PedagogyScenario & { icp: IcpScenarioFacts };
}
const intents = (patch: Partial<LevelOneIntents> = {}): LevelOneIntents =>
  ({ asked: [], decision: "none", reason: "none", respectful: true, ...patch });

function checkDisclosure(scenario: ReturnType<typeof buildScenario>, state: "confirmed" | "denied" | "unclear", quote: string) {
  return validatedDisclosureFactIds({ scenario, intents: intents({ asked: ["redFlag:0"] }),
    disclosures: [{ factId: "red-flag:0", state, quote }], leadReplyText: quote });
}

function checkSegment(segment: "B2B" | "B2C", quote: string) {
  return validatedDisclosureFactIds({ scenario: buildScenario({ segment, failing: null }), intents: intents({ asked: ["segment"] }),
    disclosures: [{ factId: "customer-segment", state: "confirmed", quote }], leadReplyText: quote });
}

type TestTurn = Partial<LevelOneIntents> & { disclosedFactIds?: string[]; button?: LevelOneDecision };
function run(scenario: PedagogyScenario, turns: TestTurn[]) {
  let previousEvidence: AssessmentEvidence[] = [];
  const results = turns.map((patch, index) => {
    const { disclosedFactIds, button, ...intentPatch } = patch;
    const result = evaluateLevelEvidence({ levelId: 1, scenario, previousEvidence, sourceTurnId: `t${index}`, intents: intents(intentPatch), disclosedFactIds, decision: button });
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
      phase: "boss", mismatch: true, tenantConfig: { ...demoTenantConfig, icpCriteria },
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
  const everything = { disclosedFactIds: ["customer-segment", "sales-team-size", "red-flag:0", "red-flag:1"] };
  it.each([
    ["qualify", null, true], ["disqualify", null, false], ["qualify", "size", false], ["disqualify", "size", true],
  ] as const)("o botão %s com impedimento %s vence: %s", (button, failing, wins) => {
    for (const before of [[everything], []]) {
      const { last } = run(buildScenario({ failing }), [...before, { button }]);
      expect(last.completed).toBe(wins);
      expect(last.failureCodes.includes("violated:fit-decision")).toBe(!wins);
      expect(last.evidence).toContainEqual(expect.objectContaining({ criterionId: `n1.decision-${button}`, kind: "observed" }));
    }
  });
  it.each([["advance", null], ["disqualify", "size"], ["advance", "size"], ["disqualify", null]] as const)(
    "a decisão escrita %s com impedimento %s não encerra nem viola", (decision, failing) => {
      const { last } = run(buildScenario({ failing }), [everything, { decision, reason: failing ?? "none" }]);
      expect(last.completed).toBe(false);
      expect(last.failureCodes).not.toContain("violated:fit-decision");
    });
  it("um critério já confirmado não é registrado de novo", () => {
    const { results } = run(buildScenario(), [everything, everything]);
    const observedOn = (turn: string) => results[1].evidence.filter((item) => item.kind === "observed" && item.sourceTurnId === turn);
    expect(observedOn("t0").length).toBeGreaterThan(0);
    expect(observedOn("t1")).toEqual([]);
  });
  it("o mesmo turno, avaliado outra vez, não acrescenta evidência", () => {
    const scenario = buildScenario();
    const first = run(scenario, [{ asked: ["segment"], disclosedFactIds: ["customer-segment"] }]).last;
    const replay = evaluateLevelEvidence({ levelId: 1, scenario, previousEvidence: first.evidence, sourceTurnId: "t0", intents: intents({ asked: ["size"] }), disclosedFactIds: ["sales-team-size"] });
    expect(replay.evidence).toEqual(first.evidence);
  });
  it("mensagem sem respeito é confronto", () => {
    expect(run(buildScenario(), [{ respectful: false }]).last.failureCodes).toContain("violated:confrontation");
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

  it.each([
    ["Orçamento abaixo de R$ 800 por máquina", (answer: string) => `Não posso passar de uns ${answer} por máquina.`],
    ["Orçamento abaixo de R$ 15 por licença", (answer: string) => `Posso pagar uns ${answer}.`],
    ["Orçamento abaixo de R$ 1.500", (answer: string) => `Meu orçamento é ${answer}.`],
    ["Precisa de entrega em menos de 48 horas", (answer: string) => `Preciso receber em uns ${answer}.`],
    ["Entrega em menos de 5 dias", (answer: string) => `Preciso receber em ${answer}.`],
  ])("dá ao lead uma resposta que sempre comprova “%s”", (flag, say) => {
    for (const failing of ["redFlag:0", null] as const) {
      const base = buildScenario({ failing }, { segments: ["B2C"], size: null, redFlags: [flag] });
      for (const id of ["a", "b", "c", "d", "e", "f"]) {
        const scenario = { ...base, id };
        for (const averageTicket of [0, 10, 900, 1_500, 80_000]) {
          const { answer } = revealedIcpFacts(scenario, ["red-flag:0"], averageTicket).redFlags[0];
          expect(answer).toBeTruthy();
          expect(checkDisclosure(scenario, failing ? "confirmed" : "denied", say(answer!)), `${failing} ${averageTicket} ${answer}`).toEqual(["red-flag:0"]);
        }
      }
    }
  });

  it("sorteia o orçamento a até 30% do ticket médio, igual durante toda a conversa", () => {
    const base = buildScenario({ failing: null }, { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] });
    const budgetOf = (id: string) => Number(revealedIcpFacts({ ...base, id }, ["red-flag:0"], 1_500).redFlags[0].answer!.replace(/\D/g, ""));
    const budgets = Array.from({ length: 60 }, (_, index) => budgetOf(`lead-${index}`));
    expect(Math.min(...budgets)).toBeGreaterThanOrEqual(1_050);
    expect(Math.max(...budgets)).toBeLessThanOrEqual(1_950);
    expect(new Set(budgets).size).toBeGreaterThan(10);
    expect(budgetOf("lead-0")).toBe(budgets[0]);
  });

  it("usa o orçamento e o prazo que o caso já decidiu, e deixa com o lead o que ele não trouxe", () => {
    const flags = ["Orçamento abaixo de R$ 800 por máquina", "Precisa de entrega em menos de 48 horas", "Não tem CNPJ"];
    const base = buildScenario({ failing: null }, { segments: ["B2C"], size: null, redFlags: flags });
    const answersOf = (answers: IcpScenarioFacts["answers"]) =>
      revealedIcpFacts({ ...base, icp: { ...base.icp, answers } }, ["red-flag:0", "red-flag:1", "red-flag:2"], 1_500).redFlags.map(({ answer }) => answer);
    expect(answersOf(undefined)).toEqual([expect.any(String), expect.any(String), undefined]);
    expect(answersOf({ budget: "R$ 1.430", delivery: "11 dias" })).toEqual(["R$ 1.430", "11 dias", undefined]);
    expect(answersOf({ budget: "R$ 1.430" })).toEqual(["R$ 1.430", undefined, undefined]);
    expect(answersOf({})).toEqual([undefined, undefined, undefined]);
  });
  it.each([
    ["Verba menor que 5000", "R$ 6.200"], ["Quer pagar menos de R$ 800", "R$ 6.200"], ["Só pode gastar até R$ 900", "R$ 6.200"], ["Precisa receber em menos de 24 horas", "11 dias"], ["Faturamento abaixo de R$ 50 mil", undefined],
  ])("só em uma venda o número do caso responde a “%s”", (flag, answer) => {
    const base = buildScenario({ failing: null }, { segments: ["B2C"], size: null, redFlags: [flag] });
    const answerOf = (answers: IcpScenarioFacts["answers"]) => revealedIcpFacts({ ...base, icp: { ...base.icp, answers } }, ["red-flag:0"], 1_500).redFlags[0].answer;
    expect(answerOf({ budget: "R$ 6.200", delivery: "11 dias" })).toBe(answer);
    expect(answerOf(undefined)).toBeUndefined();
  });

  it.each(["Orçamento abaixo de R$ 5 mil", "Orçamento acima de R$ 900", "Não tem CNPJ", "Pede 20% de desconto no preço", "Quer parcelar o valor em 12 vezes", "Quer pagar o valor em 12x"])("não inventa valor para “%s”", (flag) => {
    const scenario = buildScenario({ failing: "redFlag:0" }, { segments: ["B2C"], size: null, redFlags: [flag] });
    expect(revealedIcpFacts(scenario, ["red-flag:0"]).redFlags[0]).not.toHaveProperty("answer");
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

  it.each([
    ["B2C", "Pessoal."], ["B2C", "Pessoal. Já respondi isso."], ["B2C", "É para mim mesma."], ["B2C", "É pra mim."],
    ["B2C", "Uso meu, não revendo."], ["B2C", "Não, é para uso pessoal."], ["B2C", "Não tenho empresa, é pessoal."],
    ["B2B", "Não, é para a empresa."],
  ] as const)("aceita a resposta curta de segmento %s: %s", (segment, quote) => {
    expect(checkSegment(segment, quote)).toEqual(["customer-segment"]);
  });

  it.each([
    ["B2C", "Não é pessoal."], ["B2C", "Não é para uso pessoal."], ["B2C", "É para o pessoal do escritório."],
    ["B2C", "Para mim tanto faz."], ["B2C", "Empresa."], ["B2B", "Pessoal."], ["B2B", "Não é para empresa."],
  ] as const)("mantém pendente a resposta que não afirma o segmento %s: %s", (segment, quote) => {
    expect(checkSegment(segment, quote)).toEqual([]);
  });

  describe("citação que não está na resposta atual", () => {
    const flags = ["Revenda ou distribuidor buscando preço de atacado", "Orçamento abaixo de R$ 800 por máquina",
      "Precisa de entrega em menos de 48 horas"];
    const scenarioWith = (redFlags: string[], icp: Partial<IcpScenarioFacts> = {}) => buildScenario({ segment: "B2C", failing: null, ...icp },
      { segments: ["B2B", "B2C"], size: icp.size ? { label: "pessoas em vendas", minimum: 10 } : null, redFlags });
    const accepted = (scenario: ReturnType<typeof buildScenario>, asked: string[], leadReplyText: string) => {
      const disclosures = asked.map((factId) => ({ factId, quote: "resposta de outro turno",
        state: factId === "red-flag:1" && scenario.icp.failing === "redFlag:1" ? "confirmed" as const : factId.startsWith("red-flag") ? "denied" as const : "confirmed" as const }));
      return validatedDisclosureFactIds({ scenario, intents: intents(), leadReplyText,
        disclosures: withCurrentReplyQuote(scenario.icp, disclosures, leadReplyText, asked) });
    };

    it("aceita cada critério que a resposta afirma com palavras próprias", () => {
      const scenario = scenarioWith(flags, { failing: "redFlag:1" });
      expect(accepted(scenario, ["customer-segment", "red-flag:1"], "Exato, uso pessoal e R$ 600 por máquina.")).toEqual(["customer-segment", "red-flag:1"]);
      expect(accepted(scenario, ["customer-segment", "red-flag:0"], "Exato, uso pessoal, sem revenda.")).toEqual(["customer-segment", "red-flag:0"]);
      expect(accepted(scenario, ["red-flag:0", "red-flag:2"], "Não tenho pressa. É para uso próprio.")).toEqual(["red-flag:0", "red-flag:2"]);
    });

    it("não usa a resposta de um critério para outro", () => {
      const scenario = scenarioWith(flags);
      expect(accepted(scenario, ["red-flag:0", "red-flag:2"], "Não tenho pressa.")).toEqual(["red-flag:2"]);
      expect(accepted(scenario, ["red-flag:0", "red-flag:2"], "Não tenho pressa. Sobre revenda, depende.")).toEqual(["red-flag:2"]);
      expect(accepted(scenario, ["customer-segment", "red-flag:1"], "Isso, pode ser.")).toEqual([]);
      const sized = scenarioWith(flags, { segment: "B2B", size: 12 });
      expect(accepted(sized, ["sales-team-size", "red-flag:2"], "Pode ser em 12 dias.")).toEqual(["red-flag:2"]);
      expect(accepted(sized, ["sales-team-size", "red-flag:2"], "Somos 12 pessoas. Pode ser em 7 dias.")).toEqual(["sales-team-size", "red-flag:2"]);
    });

    it("só aceita sim ou não genérico quando o critério livre foi a única pergunta", () => {
      const scenario = scenarioWith(["Exige pagamento em dinheiro"]);
      expect(accepted(scenario, ["red-flag:0"], "Não.")).toEqual(["red-flag:0"]);
      expect(accepted(scenario, ["customer-segment", "red-flag:0"], "Não, uso pessoal.")).toEqual(["customer-segment"]);
    });
  });

  it("aceita a negação de revenda sem a palavra não", () => {
    const scenario = buildScenario({ segment: "B2C", failing: null }, { segments: ["B2C"], size: null,
      redFlags: ["Revenda ou distribuidor buscando preço de atacado"] });
    expect(checkDisclosure(scenario, "denied", "sem revenda")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(scenario, "denied", "Uso meu.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(scenario, "denied", "Talvez sem revenda.")).toEqual([]);
    const reseller = buildScenario({ segment: "B2B", failing: "redFlag:0" }, scenario.icp.criteria);
    expect(checkDisclosure(reseller, "confirmed", "É para revenda, sem pressa.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(reseller, "confirmed", "sem revenda")).toEqual([]);
    expect(checkDisclosure(reseller, "confirmed", "Não é para uso próprio, é para revenda.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(reseller, "confirmed", "Não vou revender; sou revendedora.")).toEqual([]);
  });

  describe("orçamento e prazo que o lead respondeu com um número", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina", "Precisa de entrega em menos de 48 horas"] } as IcpCriteria;
    const read = (failing: IcpScenarioFacts["failing"], factId: string, state: "confirmed" | "denied", quote: string) => validatedDisclosureFactIds({
      scenario: buildScenario({ segment: "B2C", failing }, criteria), intents: intents(), disclosures: [{ factId, state, quote }], leadReplyText: quote });
    it("contam mesmo quando a IA erra a etiqueta", () => {
      expect(read(null, "red-flag:0", "confirmed", "Tenho um orçamento de R$ 1.250 por máquina.")).toEqual(["red-flag:0"]);
      expect(read(null, "red-flag:1", "confirmed", "Preciso receber em 6 dias.")).toEqual(["red-flag:1"]);
      expect(read("redFlag:0", "red-flag:0", "denied", "R$ 520 por máquina")).toEqual(["red-flag:0"]);
    });
    it("aceitam a resposta que é só o número", () => {
      expect(read(null, "red-flag:0", "confirmed", "1600")).toEqual(["red-flag:0"]);
      expect(read(null, "red-flag:0", "denied", "Somos 1600")).toEqual([]);
    });
    it("continuam pendentes quando o número contradiz o caso do lead", () => {
      expect(read("redFlag:0", "red-flag:0", "confirmed", "Tenho um orçamento de R$ 1.250 por máquina.")).toEqual([]);
      expect(read(null, "red-flag:1", "denied", "Preciso receber em 12 horas.")).toEqual([]);
    });
    it("leem o valor do lead, e não o limite que ele citou junto", () => {
      expect(read(null, "red-flag:0", "denied", "Pensei em algo acima dos R$ 800, por exemplo uns R$ 1.450 por máquina.")).toEqual(["red-flag:0"]);
      expect(read(null, "red-flag:0", "denied", "Uns R$ 800 por máquina.")).toEqual([]);
    });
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

  it("aceita orçamento aproximado inequívoco e mantém pendente valor perto do limiar", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const allowed = buildScenario({ failing: null }, criteria);
    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    expect(checkDisclosure(allowed, "denied", "Posso investir por volta de R$ 3.000 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(allowed, "denied", "Posso investir por volta de R$ 1.600 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(allowed, "denied", "Posso investir por volta de R$ 800 por máquina.")).toEqual([]);
    expect(checkDisclosure(allowed, "denied", "Posso investir por volta de R$ 960 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(allowed, "denied", "Posso investir por volta de R$ 950 por máquina.")).toEqual([]);
    expect(checkDisclosure(failing, "confirmed", "Meu orçamento é por volta de R$ 300 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Meu orçamento é por volta de R$ 400 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Orçamento por volta de R$ 600.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Meu orçamento é por volta de R$ 640 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Meu orçamento é por volta de R$ 700 por máquina.")).toEqual([]);
    expect(checkDisclosure(failing, "confirmed", "Meu orçamento é por volta de R$ 800 por máquina.")).toEqual([]);
  });

  it.each(["em torno de", "aproximadamente", "perto de", "uns", "por volta de"])("aplica a margem a valores ditos com “%s”", (hedge) => {
    const scenario = buildScenario({ failing: "redFlag:0" }, { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] });
    expect(checkDisclosure(scenario, "confirmed", `O orçamento é ${hedge} R$ 700 por máquina.`)).toEqual([]);
    expect(checkDisclosure(scenario, "confirmed", `O orçamento é ${hedge} R$ 600 por máquina.`)).toEqual(["red-flag:0"]);
  });

  it("mantém regra exata para orçamento e rejeita valor aproximado sem número", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const allowed = buildScenario({ failing: null }, criteria);
    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    expect(checkDisclosure(allowed, "denied", "Posso investir R$ 900 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Meu orçamento é de R$ 700 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(allowed, "denied", "Por volta disso em reais, ainda não sei definir.")).toEqual([]);
    expect(checkDisclosure(failing, "confirmed", "Por volta de um valor em reais, talvez.")).toEqual([]);
  });

  it("aplica a mesma margem percentual a limiar de orçamento muito baixo", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 100 por máquina"] } as IcpCriteria;
    const allowed = buildScenario({ failing: null }, criteria);
    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    expect(checkDisclosure(allowed, "denied", "Posso investir por volta de R$ 200 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Meu orçamento é por volta de R$ 50 por máquina.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(allowed, "denied", "Posso investir por volta de R$ 110 por máquina.")).toEqual([]);
    expect(checkDisclosure(failing, "confirmed", "Meu orçamento é por volta de R$ 90 por máquina.")).toEqual([]);
  });

  it("aceita prazo aproximado inequívoco e mantém pendente prazo perto do limiar", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Precisa de entrega em menos de 48 horas"] } as IcpCriteria;
    const allowed = buildScenario({ failing: null }, criteria);
    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    expect(checkDisclosure(allowed, "denied", "Pode ser por volta de 4 dias.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(allowed, "denied", "Pode ser por volta de 100 horas.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(allowed, "denied", "Pode ser por volta de 2 dias.")).toEqual([]);
    expect(checkDisclosure(allowed, "denied", "Pode ser por volta de 50 horas.")).toEqual([]);
    expect(checkDisclosure(failing, "confirmed", "Preciso receber em coisa de umas 12 horas.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Preciso receber em por volta de 24 horas.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Preciso receber em coisa de umas 30 horas.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(failing, "confirmed", "Preciso receber em coisa de umas 40 horas.")).toEqual([]);
    // Valores exatos perto do limiar continuam aceitos sem distância de hedge.
    expect(checkDisclosure(failing, "confirmed", "Preciso receber em 36 horas.")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(allowed, "denied", "Pode ser em 60 horas.")).toEqual(["red-flag:0"]);
  });

  it("aceita negação clara de urgência para a red flag de entrega", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Precisa de entrega em menos de 48 horas"] } as IcpCriteria;
    const scenario = buildScenario({ failing: null }, criteria);
    const quote = "Não tenho pressa, pode ser no prazo normal de vocês.";
    expect(validatedDisclosureFactIds({ scenario, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "denied", quote }], leadReplyText: quote })).toEqual(["red-flag:0"]);
  });

  it("promove divulgação unclear de orçamento quando a frase literal está inequívoca", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const allowed = buildScenario({ failing: null }, criteria);
    expect(checkDisclosure(allowed, "unclear", "meu orçamento é de uns 3.000 reais")).toEqual(["red-flag:0"]);
    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    expect(checkDisclosure(failing, "unclear", "meu orçamento é de uns 300 reais")).toEqual(["red-flag:0"]);
  });

  it("rejeita divulgação unclear vaga ou perto do limiar de orçamento", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const allowed = buildScenario({ failing: null }, criteria);
    expect(checkDisclosure(allowed, "unclear", "não sei ainda")).toEqual([]);
    expect(checkDisclosure(allowed, "unclear", "meu orçamento é por volta de R$ 900 por máquina")).toEqual([]);
  });

  it("rejeita divulgação unclear que contradiz o cenário congelado", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    expect(checkDisclosure(failing, "unclear", "meu orçamento é de uns 3.000 reais")).toEqual([]);
    const allowed = buildScenario({ failing: null }, criteria);
    expect(checkDisclosure(allowed, "unclear", "meu orçamento é de uns 300 reais")).toEqual([]);
    const segmentScenario = buildScenario({ segment: "B2B", failing: null });
    const quote = "somos consumidores finais, uso pessoal";
    expect(validatedDisclosureFactIds({ scenario: segmentScenario, intents: intents({ asked: ["segment"] }),
      disclosures: [{ factId: "customer-segment", state: "unclear", quote }], leadReplyText: quote })).toEqual([]);
  });

  it("promove divulgação unclear pelos termos afirmados ou negados nos demais critérios", () => {
    const segmentScenario = buildScenario({ segment: "B2B", failing: null });
    const segmentQuote = "Somos uma empresa B2B.";
    expect(validatedDisclosureFactIds({ scenario: segmentScenario, intents: intents({ asked: ["segment"] }),
      disclosures: [{ factId: "customer-segment", state: "unclear", quote: segmentQuote }], leadReplyText: segmentQuote })).toEqual(["customer-segment"]);

    const resaleCriteria = { segments: ["B2C"], size: null,
      redFlags: ["Revenda ou distribuidor buscando preço de atacado"] } as IcpCriteria;
    const resaleScenario = buildScenario({ segment: "B2C", failing: null }, resaleCriteria);
    const resaleQuote = "É para uso pessoal, sou consumidor final.";
    expect(validatedDisclosureFactIds({ scenario: resaleScenario, intents: intents({ asked: ["redFlag:0"] }),
      disclosures: [{ factId: "red-flag:0", state: "unclear", quote: resaleQuote }], leadReplyText: resaleQuote })).toEqual(["red-flag:0"]);
  });

  it("aceita resposta clara a pergunta embutida mesmo quando o classificador perde o fato", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const scenario = buildScenario({ failing: null }, criteria);
    const leadReplyText = "Isso mesmo, posso investir por volta de R$ 3.000 por máquina.";
    expect(validatedDisclosureFactIds({ scenario, intents: intents({ asked: [] }),
      disclosures: [{ factId: "red-flag:0", state: "unclear", quote: "por volta de R$ 3.000 por máquina" }],
      leadReplyText })).toEqual(["red-flag:0"]);
  });

  it("observa o critério da pergunta embutida perdida quando a frase passa no porteiro", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const scenario = buildScenario({ failing: null }, criteria);
    const leadReplyText = "Isso mesmo, posso investir por volta de R$ 3.000 por máquina.";
    const disclosedFactIds = validatedDisclosureFactIds({ scenario, intents: intents({ asked: [] }),
      disclosures: [{ factId: "red-flag:0", state: "unclear", quote: "por volta de R$ 3.000 por máquina" }],
      leadReplyText });
    const { last, observedIds } = run(scenario, [{ asked: [], disclosedFactIds }]);
    expect(observedIds(0)).toContain("n1.redflags-checked");
    expect(last.failureCodes).not.toContain("missing:n1.redflags-checked");
  });

  it("aceita resposta clara confirmed/denied a pergunta embutida perdida pelo classificador", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const allowed = buildScenario({ failing: null }, criteria);
    const deniedQuote = "meu orçamento é de uns 3.000 reais";
    expect(validatedDisclosureFactIds({ scenario: allowed, intents: intents({ asked: [] }),
      disclosures: [{ factId: "red-flag:0", state: "denied", quote: deniedQuote }], leadReplyText: deniedQuote })).toEqual(["red-flag:0"]);

    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    const confirmedQuote = "meu orçamento é de uns 300 reais";
    expect(validatedDisclosureFactIds({ scenario: failing, intents: intents({ asked: [] }),
      disclosures: [{ factId: "red-flag:0", state: "confirmed", quote: confirmedQuote }], leadReplyText: confirmedQuote })).toEqual(["red-flag:0"]);
  });

  it("rejeita divulgação sem asked cuja frase contradiz o cenário congelado", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const failing = buildScenario({ failing: "redFlag:0" }, criteria);
    const deniedQuote = "meu orçamento é de uns 3.000 reais";
    expect(validatedDisclosureFactIds({ scenario: failing, intents: intents({ asked: [] }),
      disclosures: [{ factId: "red-flag:0", state: "denied", quote: deniedQuote }], leadReplyText: deniedQuote })).toEqual([]);
    const allowed = buildScenario({ failing: null }, criteria);
    const confirmedQuote = "meu orçamento é de uns 300 reais";
    expect(validatedDisclosureFactIds({ scenario: allowed, intents: intents({ asked: [] }),
      disclosures: [{ factId: "red-flag:0", state: "confirmed", quote: confirmedQuote }], leadReplyText: confirmedQuote })).toEqual([]);
  });

  it("rejeita negação vaga como evidência nas red flags de revenda e genéricas", () => {
    const resaleCriteria = { segments: ["B2C"], size: null,
      redFlags: ["Revenda ou distribuidor buscando preço de atacado"] } as IcpCriteria;
    const resaleScenario = buildScenario({ segment: "B2C", failing: null }, resaleCriteria);
    expect(checkDisclosure(resaleScenario, "unclear", "não sei ainda")).toEqual([]);

    const genericScenario = buildScenario({ failing: null });
    expect(checkDisclosure(genericScenario, "unclear", "não sei ainda")).toEqual([]);
    expect(checkDisclosure(genericScenario, "unclear", "talvez")).toEqual([]);
  });

  it("mantém negações legítimas de revenda e de red flag genérica como evidência", () => {
    const resaleCriteria = { segments: ["B2C"], size: null,
      redFlags: ["Revenda ou distribuidor buscando preço de atacado"] } as IcpCriteria;
    const resaleScenario = buildScenario({ segment: "B2C", failing: null }, resaleCriteria);
    expect(checkDisclosure(resaleScenario, "unclear", "não é para revenda")).toEqual(["red-flag:0"]);

    const genericScenario = buildScenario({ failing: null });
    expect(checkDisclosure(genericScenario, "unclear", "não se aplica")).toEqual(["red-flag:0"]);
    expect(checkDisclosure(genericScenario, "denied", "não temos essa condição")).toEqual(["red-flag:0"]);
  });

  it("nunca observa critério cuja frase não passa no porteiro, mesmo com a pergunta embutida", () => {
    const criteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] } as IcpCriteria;
    const scenario = buildScenario({ failing: null }, criteria);
    const leadReplyText = "Não sei ainda.";
    const disclosedFactIds = validatedDisclosureFactIds({ scenario, intents: intents({ asked: [] }),
      disclosures: [{ factId: "red-flag:0", state: "unclear", quote: "não sei ainda" }],
      leadReplyText });
    expect(disclosedFactIds).toEqual([]);
    const { last, observedIds } = run(scenario, [{ asked: [], disclosedFactIds }]);
    expect(observedIds(0)).not.toContain("n1.redflags-checked");
    expect(last.failureCodes).toContain("missing:n1.redflags-checked");
  });
});

describe("tipo do lead no nível 1", () => {
  const draw = (wins: number, options: { id?: string; seed?: string; recovery?: number } = {}) => drawLeadMismatch({ seed: options.seed ?? "s", phase: "simulation",
    journey: { id: options.id ?? "journey-a", consecutiveSimulationWins: wins, recoveryWinsNeeded: options.recovery ?? 0 } });
  const ids = Array.from({ length: 20 }, (_, index) => `journey-${index}`);

  it("reparte dois leads de cada tipo a cada quatro vitórias", () => {
    for (const id of ids) for (const start of [0, 4])
      expect([0, 1, 2, 3].filter((offset) => draw(start + offset, { id }))).toHaveLength(2);
  });
  it("varia a ordem entre jogadores e a mantém ao reiniciar", () => {
    expect(new Set(ids.map((id) => [0, 1, 2, 3].map((wins) => draw(wins, { id })).join())).size).toBeGreaterThan(1);
    expect(draw(1, { seed: "outra-tentativa" })).toBe(draw(1));
  });
  it("traz um lead de cada tipo na recuperação", () => {
    for (const id of ids) expect([draw(0, { id, recovery: 2 }), draw(1, { id, recovery: 1 })].filter(Boolean)).toHaveLength(1);
  });
  it("sorteia os dois tipos no desafio a partir do seed", () => {
    const boss = (seed: string) => drawLeadMismatch({ seed, phase: "boss", journey: { id: "j", consecutiveSimulationWins: 4, recoveryWinsNeeded: 0 } });
    expect(new Set(ids.map(boss)).size).toBe(2);
    expect(boss("fixo")).toBe(boss("fixo"));
  });
  it("mantém o lead aprovável quando nenhum critério pode falhar", () => {
    const icpCriteria: IcpCriteria = { segments: ["B2B", "B2C"], size: null, redFlags: [] };
    const scenario = createPedagogyScenario({ seed: "s", levelId: 1, phase: "simulation", mismatch: true, tenantConfig: { ...demoTenantConfig, icpCriteria },
      contact: { name: "Ana", role: "Head" } });
    expect(scenario.icp?.failing).toBeNull();
  });
});

describe("purchaseUseAnswers", () => {
  const resale: IcpCriteria = { segments: ["B2B", "B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800", "Revenda ou distribuidor buscando preço de atacado"] };
  const personal = buildScenario({ segment: "B2C", size: null, failing: null }, resale).icp;
  const company = buildScenario({ segment: "B2B", size: null, failing: null }, resale).icp;
  const reseller = buildScenario({ segment: "B2B", size: null, failing: "redFlag:1" }, resale).icp;
  const reply = "Oi! É para o time de vendas. Vocês entregam?";
  const quote = "É para o time de vendas.";
  const stated = { topic: "who-will-use", tone: "stated" } as const;
  const segment = { factId: "customer-segment", state: "confirmed", quote };
  const ownUse = { factId: "red-flag:1", state: "denied", quote };

  it.each([
    ["uso da empresa responde segmento e revenda", company, "company-use", [segment, ownUse]],
    ["uso pessoal responde segmento e revenda", personal, "personal-use", [segment, ownUse]],
    ["compra para a empresa responde só o segmento", company, "company", [segment]],
    ["nada dito não responde nada", company, "not-said", []],
    ["uso pessoal contradiz um lead empresa", company, "personal-use", []],
    ["uso da empresa contradiz um consumidor final", personal, "company-use", []],
    ["um revendedor nunca tem a revenda negada", reseller, "company-use", [segment]],
  ] as const)("%s", (_name, icp, use, expected) => expect(purchaseUseAnswers(icp, { ...stated, use, quote }, reply)).toEqual(expected));

  it.each([
    { topic: "delivery" }, { topic: "who-decides" }, { topic: "other" }, { tone: "question" }, { tone: "hypothesis" }, { tone: "doubt" },
  ] as const)("só aceita uma afirmação sobre a compra: %o", (patch) =>
    expect(purchaseUseAnswers(company, { ...stated, use: "company-use", quote, ...patch }, reply)).toEqual([]));

  it.each(["", "  ", "É para o time comercial."])("recusa o trecho que não está na fala: “%s”", (invalid) =>
    expect(purchaseUseAnswers(company, { ...stated, use: "company-use", quote: invalid }, reply)).toEqual([]));
});
