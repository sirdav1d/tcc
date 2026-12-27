import { describe, expect, it } from "vitest";
import { EMPTY_DIAGNOSIS_PROGRESS } from "@/helpers/game/diagnosis-turn";
import { EMPTY_NEGOTIATION_PROGRESS } from "@/helpers/game/negotiation-turn";
import { saleTelemetry } from "@/helpers/game/opportunity-record";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { demoTenantConfig } from "@/constants/demo";
import { negotiation } from "./support/negotiation";
import type { DiagnosisStage, HandoffProgress, IcpScenarioFacts, PedagogyScenario, SaleProgress } from "@/types/pedagogy";

const icp: IcpScenarioFacts = { criteria: { segments: ["B2B"], size: null, redFlags: ["Orçamento abaixo de R$ 800"] }, segment: "B2B", size: null, failing: null };
const clue = (stage: DiagnosisStage) => ({ id: `${stage}-1`, stage, fact: `Fato ${stage}.`, topic: "Tema", question: "Pergunta?", decisive: true });
const scenario: PedagogyScenario = {
  ...createPedagogyScenario({ seed: "n4-record", levelId: 4, phase: "simulation", tenantConfig: demoTenantConfig, contact: { name: "Renata Lima", role: "Head" } }),
  icp, negotiation, leadCase: { complaint: "Trava.", request: "um computador", requestFits: true, need: "um computador", reason: "Trava.", clues: [clue("today"), clue("obstacle")], closing: { ready: "", closed: "" } },
};
const inOffer: SaleProgress = { moment: "offer", gate: null, startedAt: { profile: 0, problem: 3, offer: 5 } };
const conversation = Array.from({ length: 8 }, (_, index) => ({ role: index % 2 ? "user" as const : "assistant" as const, content: "Fala." }));
const diagnosis = { ...EMPTY_DIAGNOSIS_PROGRESS, toldClues: [{ clueId: "obstacle-1", quote: "Trava." }, { clueId: "today-1", quote: "Uso todo dia." }] };
const mistakes = [{ kind: "early-discount" as const, quote: "Consigo 5% agora.", at: 2 }];
const record = (overrides: Partial<Parameters<typeof saleTelemetry>[0]> = {}) =>
  saleTelemetry({ sale: inOffer, scenario, conversation, kind: "message", ended: false, diagnosis, negotiation: { ...EMPTY_NEGOTIATION_PROGRESS, mistakes }, ...overrides });

describe("telemetry of a sale", () => {
  it("records the stages discovered and the mistakes with their excerpt while the match runs, and nothing of the case", () => {
    const active = record();
    expect(active).toMatchObject({ discovered: ["today", "obstacle"], mistakes });
    expect(JSON.stringify(active)).not.toContain(negotiation.conditions[0].text);
    for (const key of ["fits", "decisionRight", "objection", "literal", "answer"]) expect(active).not.toHaveProperty(key);
  });

  it("adds the objection and the condition that answered it once the match has ended", () => {
    expect(record({ ended: true })).toMatchObject({ objection: negotiation.objection, literal: negotiation.literal, answer: negotiation.conditions[0].text });
  });

  it.each([
    ["qualify", null, true], ["disqualify", null, false], ["qualify", "redFlag:0", false], ["disqualify", "redFlag:0", true],
  ] as const)("after the end, says whether %s was right for a lead failing %s", (kind, failing, right) => {
    const sale: SaleProgress = { moment: "profile", gate: null, startedAt: { profile: 0 } };
    expect(record({ sale, kind, ended: true, scenario: { ...scenario, icp: { ...icp, failing } } })).toMatchObject({ decision: kind, fits: failing === null, decisionRight: right });
  });

  it("has no verdict on a decision that was never made", () => {
    expect(record({ sale: { moment: "profile", gate: null, startedAt: { profile: 0 } }, ended: true })).toMatchObject({ decision: null, decisionRight: null });
  });

  it("counts the reports and the wrong times as they happen, and tells the verdict on each CRM field only after the end", () => {
    const handoff: HandoffProgress = {
      reports: [{ text: "Relatório um", approved: false, notice: "Aviso" }, { text: "Relatório dois", approved: true, notice: null }],
      crm: [{ field: "budget", verdict: "right" }, { field: "timing", verdict: "not-said" }], triedSlotIds: ["h1", "h1"], slotId: "h2",
    };
    const sale: SaleProgress = { moment: "handoff", gate: "schedule", startedAt: { ...inOffer.startedAt, handoff: 7 } };
    const active = record({ sale, handoff });
    expect(active).toMatchObject({ moment: "handoff", reports: 2, wrongTimes: 2, messages: { profile: 1, problem: 1, offer: 1 } });
    expect(active).not.toHaveProperty("crm");
    expect(record({ sale, handoff, ended: true })).toMatchObject({ reports: 2, wrongTimes: 2, crm: { budget: "right", timing: "not-said" }, messages: { handoff: 1 } });
    expect(record({ sale })).not.toHaveProperty("reports");
  });

  it("leaves out what it was not told instead of recording that nothing happened", () => {
    const partial = record({ diagnosis: undefined, negotiation: undefined });
    expect(partial).not.toHaveProperty("discovered");
    expect(partial).not.toHaveProperty("mistakes");
  });
});
