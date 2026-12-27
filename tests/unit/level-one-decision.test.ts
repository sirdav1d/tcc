import { describe, expect, it } from "vitest";
import { decisionFeedback, decisionMessage, hideVerdicts, levelOneConversation, levelOneDecision } from "@/helpers/game/level-one-decision";
import type { GameLevelId, IcpCriteria } from "@/types/domain";
import type { AssessmentEvidence, IcpCriterionRef, LevelOneDecision } from "@/types/pedagogy";
import type { AttemptChecklistItem } from "@/types/simulation";

type State = AttemptChecklistItem["state"];
const flag = (index: number, label: string, state: State): AttemptChecklistItem => ({ id: `red-flag:${index}`, label, state });
const segment = (state: State): AttemptChecklistItem => ({ id: "segment", label: "Segmento", state });

describe("momento da conversa do nível 1", () => {
  const talk = (sellerMessages: number) => [{ id: "o", role: "assistant" as const, content: "Oi" },
    ...Array.from({ length: sellerMessages }, (_, index) => ({ id: `u${index}`, role: "user" as const, content: "?" }))];
  const conversation = (sellerMessages: number, checklist: AttemptChecklistItem[], levelId: GameLevelId = 1) =>
    levelOneConversation({ levelId, messages: talk(sellerMessages), checklist });

  it.each([[0, 0, false], [1, 0, false], [10, 9, false], [11, 10, true]] as const)(
    "com %i mensagens do vendedor, conta %i perguntas e encerra: %s", (sent, questions, closed) => {
      expect(conversation(sent, [segment("pending")])).toEqual({ questions, closed });
    });
  it("encerra quando todos os critérios foram respondidos, mesmo com um critério só", () => {
    expect(conversation(2, [segment("answered")]).closed).toBe(true);
    expect(conversation(2, []).closed).toBe(false);
  });
  it("uma red flag confirmada não encerra a conversa com critérios em aberto", () => {
    expect(conversation(3, [segment("pending"), flag(0, "Revenda", "verified-blocking")]).closed).toBe(false);
  });
  it("os outros níveis não encerram por esta regra", () => {
    expect(conversation(20, [segment("answered")], 3).closed).toBe(false);
  });
  it("esconde o veredito e mantém o que ainda não foi respondido", () => {
    expect(hideVerdicts([segment("verified-ok"), flag(0, "Revenda", "verified-blocking"), flag(1, "Prazo", "pending")]).map((item) => item.state))
      .toEqual(["answered", "answered", "pending"]);
  });
  it("só os dois botões são uma decisão", () => {
    expect((["qualify", "disqualify", "message", "diagnosis", undefined] as const).map(levelOneDecision)).toEqual(["qualify", "disqualify", null, null, null]);
  });
});

describe("mensagem de desqualificação", () => {
  const icpCriteria: IcpCriteria = { segments: ["B2B"], size: { label: "vendedores", minimum: 10 }, redFlags: [] };
  const refusal = (item: AttemptChecklistItem | null, criteria: IcpCriteria | null = icpCriteria) =>
    decisionMessage("disqualify", { checklist: item ? [item] : [], icpCriteria: criteria });

  it("cita o impedimento confirmado e usa um texto neutro sem ele", () => {
    const known = ["Orçamento abaixo de R$ 800", "Entrega em menos de 48 horas", "Revenda ou distribuidor"].map((label) => refusal(flag(0, label, "verified-blocking")));
    const neutral = refusal(null);
    expect(new Set([...known, neutral]).size).toBe(4);
    expect(refusal(flag(0, "Não tem CNPJ", "verified-blocking"))).toContain("Não tem CNPJ");
    expect(refusal({ id: "size", label: "Porte mínimo", state: "verified-blocking" })).toContain("10 vendedores");
    expect(refusal(segment("verified-blocking"))).not.toBe(refusal(segment("verified-blocking"), { ...icpCriteria, segments: ["B2C"] }));
    expect(refusal(flag(0, "Revenda", "answered"))).toBe(neutral);
    expect(refusal(segment("verified-blocking"), null)).toBe(neutral);
    expect(refusal({ id: "size", label: "Porte mínimo", state: "verified-blocking" }, null)).toBe(neutral);
  });
});

describe("mensagem de qualificação", () => {
  it("só passa o lead ao especialista onde a conversa termina na decisão", () => {
    const qualify = (levelId?: GameLevelId) => decisionMessage("qualify", { checklist: [], icpCriteria: null, levelId });
    expect(qualify(1)).toBe(qualify());
    expect(qualify(4)).not.toBe(qualify());
  });
});

describe("feedback da decisão", () => {
  const observed = (factIds: string[]): AssessmentEvidence => ({ id: "prior", criterionId: "n1.x", sourceTurnId: "prior", kind: "observed", ruleVersion: "pedagogy-v2", factIds });
  const verdict = (decision: LevelOneDecision, failing: IcpCriterionRef | null, known: string[]) =>
    decisionFeedback({ decision, evidence: [observed(known)],
      icp: { criteria: { segments: ["B2B"], size: null, redFlags: ["Orçamento abaixo de R$ 800", "Não tem CNPJ"] }, segment: "B2B", size: null, failing } });
  const all = ["customer-segment", "red-flag:0", "red-flag:1"];

  it("dá um feedback próprio para cada situação", () => {
    const texts = [verdict("qualify", null, all), verdict("disqualify", "redFlag:0", all), verdict("disqualify", "redFlag:0", ["red-flag:0"]),
      verdict("qualify", "redFlag:0", ["red-flag:0"]), verdict("qualify", "redFlag:0", ["customer-segment"]), verdict("disqualify", null, all)];
    expect(new Set(texts).size).toBe(texts.length);
  });
  it("nomeia os critérios que ficaram em aberto e a condição livre do gestor", () => {
    const open = verdict("disqualify", "redFlag:0", ["red-flag:0"]);
    expect(open).toContain("segmento");
    expect(open).toContain("Não tem CNPJ");
    expect(verdict("disqualify", "redFlag:1", all)).toContain("Não tem CNPJ");
  });
  it("só fala do atendimento real quando tudo foi respondido e algo impede", () => {
    const realLife = "Em um atendimento real";
    expect(verdict("disqualify", "redFlag:0", all)).toContain(realLife);
    expect(verdict("qualify", "redFlag:0", all)).toContain(realLife);
    expect(verdict("disqualify", "redFlag:0", ["red-flag:0"])).not.toContain(realLife);
    expect(verdict("qualify", null, all)).not.toContain(realLife);
  });
});
