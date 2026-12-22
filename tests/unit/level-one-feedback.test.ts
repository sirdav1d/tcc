import { describe, expect, it } from "vitest";
import { levelOneFeedback, redFlagQuestion } from "@/helpers/game/level-one-feedback";
import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { LEVEL_ONE_SEGMENT_QUESTION } from "@/constants/pedagogy";
import { buildLevelCase } from "./support/pedagogy-cases";
import type { AssessmentEvidence, LevelOneIntents, PedagogyScenario } from "@/types/pedagogy";

const BUDGET_FLAG = "Orçamento abaixo de R$ 800 por máquina";
const BUDGET_QUESTION = redFlagQuestion(BUDGET_FLAG);

function scenario(): PedagogyScenario {
  const base = buildLevelCase(1, "simulation").scenario!;
  return { ...base, icp: { criteria: { segments: ["B2B", "B2C"], size: null,
    redFlags: [BUDGET_FLAG, "Revenda ou distribuidor buscando preço de atacado", "Precisa de entrega em menos de 48 horas"] },
    segment: "B2C", size: null, failing: null } } as PedagogyScenario;
}

function observed(criterionId: string, factIds: string[]): AssessmentEvidence {
  return { id: `prior:${criterionId}`, criterionId, sourceTurnId: "prior", kind: "observed", ruleVersion: "pedagogy-v2", factIds };
}

const segmentConfirmed = observed("n1.segment-confirmed", ["customer-segment"]);
const noAsk: LevelOneIntents = { asked: [], decision: "none", reason: "none", respectful: true };

describe("feedback do nível 1 que nunca regride para o genérico", () => {
  it("(a) fato vago de orçamento nomeia o que faltou, mesmo sem asked neste turno", () => {
    const feedback = levelOneFeedback({ scenario: scenario(), evidence: [segmentConfirmed],
      failureCodes: [], completed: false, intents: noAsk, vagueFactId: "red-flag:0" });
    expect(feedback).toContain("valor concreto por máquina");
    expect(feedback).not.toContain(`pergunte: “${BUDGET_QUESTION}”`);
  });

  it("(a) fato vago de revenda não pede um valor, mesmo citando preço de atacado", () => {
    const feedback = levelOneFeedback({ scenario: scenario(), evidence: [segmentConfirmed],
      failureCodes: [], completed: false, intents: noAsk, vagueFactId: "red-flag:1" });
    expect(feedback).toContain("revenda");
    expect(feedback).not.toContain("valor concreto");
  });

  it("(b) segundo turno vago no mesmo critério continua específico", () => {
    const turn = () => levelOneFeedback({ scenario: scenario(), evidence: [segmentConfirmed],
      failureCodes: [], completed: false, intents: noAsk, vagueFactId: "red-flag:0" });
    expect(turn()).toContain("faixa aproximada");
    expect(turn()).toContain("valor concreto por máquina");
    expect(turn()).not.toContain(`pergunte: “${BUDGET_QUESTION}”`);
  });

  it("(c) sem fato vago e critério nunca perguntado mantém a sugestão genérica", () => {
    const feedback = levelOneFeedback({ scenario: scenario(), evidence: [],
      failureCodes: [], completed: false, intents: noAsk, vagueFactId: null });
    expect(feedback).toContain(`Na próxima, pergunte: “${LEVEL_ONE_SEGMENT_QUESTION}”`);
  });

  it("(d) critério já confirmado não aparece como pendente vago", () => {
    const feedback = levelOneFeedback({ scenario: scenario(),
      evidence: [segmentConfirmed, observed("n1.red-flag:0", ["red-flag:0"])],
      failureCodes: [], completed: false, intents: noAsk, vagueFactId: "red-flag:0" });
    expect(feedback).not.toContain("valor concreto por máquina");
    expect(feedback).toContain(BUDGET_FLAG);
  });

  it("avaliação expõe o fato vago do turno e o prioriza no feedback", () => {
    const base = buildLevelCase(1, "simulation");
    const evaluation = evaluateSdrInput({ ...base, scenario: scenario(), previousEvidence: [segmentConfirmed],
      sourceTurnId: "vague-budget", message: "Qual é o orçamento disponível?",
      intents: { asked: ["redFlag:0"], decision: "none", reason: "none", respectful: true }, disclosedFactIds: [] });
    expect(evaluation.levelOne).toEqual({ vagueFactId: "red-flag:0", decisionNotice: null });
    expect(evaluation.feedback).toContain("valor concreto por máquina");
    expect(evaluation.feedback).not.toContain(`pergunte: “${BUDGET_QUESTION}”`);
  });

  it("avaliação não marca fato vago quando a divulgação validou neste turno", () => {
    const base = buildLevelCase(1, "simulation");
    const evaluation = evaluateSdrInput({ ...base, scenario: scenario(), previousEvidence: [segmentConfirmed],
      sourceTurnId: "valid-budget", message: "Qual é o orçamento disponível?",
      intents: { asked: ["redFlag:0"], decision: "none", reason: "none", respectful: true },
      disclosedFactIds: ["red-flag:0"] });
    expect(evaluation.levelOne).toEqual({ vagueFactId: null, decisionNotice: null });
  });

  it("avaliação marca decisão antecipada como incompleta e não marca turno sem decisão", () => {
    const base = buildLevelCase(1, "simulation");
    const early = evaluateSdrInput({ ...base, scenario: scenario(), previousEvidence: [segmentConfirmed],
      sourceTurnId: "early-decision", message: "Podemos avançar com a proposta.",
      intents: { asked: [], decision: "advance", reason: "none", respectful: true }, disclosedFactIds: [] });
    const noDecision = evaluateSdrInput({ ...base, scenario: scenario(), previousEvidence: [segmentConfirmed],
      sourceTurnId: "no-decision", message: "Qual é o orçamento disponível?", intents: noAsk, disclosedFactIds: [] });
    expect(early.levelOne?.decisionNotice).toBe("incomplete");
    expect(noDecision.levelOne?.decisionNotice).toBeNull();
  });
});

describe("feedback final de desqualificação por segmento ou porte", () => {
  const failingScenario = (failing: "segment" | "size"): PedagogyScenario => {
    const base = scenario();
    return { ...base, icp: { ...base.icp!, size: 3, failing,
      criteria: { ...base.icp!.criteria, size: { minimum: 10, label: "vendedores" } } } } as PedagogyScenario;
  };
  const completed = (lead: PedagogyScenario, decision: LevelOneIntents["decision"]) => levelOneFeedback({ scenario: lead, evidence: [segmentConfirmed],
    failureCodes: [], completed: true, intents: { asked: [], decision, reason: "none", respectful: true } });

  it.each(["segment", "size"] as const)("(e) desqualificar por critério de %s não diz que o lead pode avançar", (failing) => {
    const lead = failingScenario(failing);
    expect(completed(lead, "disqualify")).not.toBe(completed(lead, "advance"));
    expect(completed(lead, "disqualify")).not.toContain("avançar foi a decisão certa");
  });
});
