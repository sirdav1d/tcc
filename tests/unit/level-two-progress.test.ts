import { describe, expect, it } from "vitest";
import {
  buildDiagnosisPanel,
  diagnosisDrawerTransition,
  emptyDiagnosis,
  leadFirstName,
  levelTwoDiagnosis,
  missingStageNotices,
} from "@/helpers/game/level-two-progress";
import { buildSaleAttempt } from "./support/attempt";
import type { AttemptDiagnosis, AttemptView } from "@/types/simulation";

function diagnosis(overrides: Partial<AttemptDiagnosis> = {}): AttemptDiagnosis {
  return {
    moment: "conversation", questions: 3, submissionsLeft: 2, notice: null, draft: null, result: null,
    stages: [{ id: "today", done: true }, { id: "obstacle", done: false }],
    hints: [{ topic: "frequência de uso", question: "Usa todo dia?" }, { topic: "jogos", question: "Quais jogos?" }],
    ...overrides,
  };
}

describe("level two diagnosis panel", () => {
  it("marks each stage as done only when the server says so, in method order", () => {
    const panel = buildDiagnosisPanel(diagnosis(), "simulation");
    expect(panel.stages.map(({ id, done }) => [id, done])).toEqual([["today", true], ["obstacle", false]]);
  });

  it("shows the stages of the attempt, and all three while the lead has not opened it", () => {
    const three = ["today", "obstacle", "impact"];
    const idsOf = (item: AttemptDiagnosis) => buildDiagnosisPanel(item, "simulation").stages.map(({ id }) => id);
    expect(idsOf(diagnosis({ stages: three.map((id) => ({ id: id as "impact", done: false })) }))).toEqual(three);
    for (const waiting of [null, diagnosis({ questions: 0 })]) expect(idsOf(levelTwoDiagnosis(waiting, "simulation"))).toEqual(three);
    // An attempt from before the third stage keeps its two.
    expect(idsOf(levelTwoDiagnosis(diagnosis(), "simulation"))).toEqual(["today", "obstacle"]);
  });

  const done = [{ id: "today" as const, done: true }, { id: "obstacle" as const, done: true }];
  it("offers the ideas of the last answer, or the ones written with the case until there are any", () => {
    expect(buildDiagnosisPanel(diagnosis(), "simulation", ["E ontem, como foi?"]).ideas).toEqual(["E ontem, como foi?"]);
    expect(buildDiagnosisPanel(diagnosis(), "simulation").ideas).toEqual(["Usa todo dia?", "Quais jogos?"]);
    expect(buildDiagnosisPanel(diagnosis({ stages: done, moment: "ready" }), "simulation", ["E ontem?"]).ideas).toEqual([]);
  });

  it("keeps the ideas written with the case out of sight until the lead has answered a question", () => {
    expect(buildDiagnosisPanel(diagnosis({ questions: 0 }), "simulation").ideas).toEqual([]);
    expect(buildDiagnosisPanel(diagnosis({ questions: 0 }), "simulation", ["O que mudou agora?"]).ideas).toEqual(["O que mudou agora?"]);
  });

  it("does not invite the player to write the diagnosis of a finished attempt", () => {
    const result = { need: "n", reason: "r", diagnosis: "d", supports: [], missed: [], comment: "" };
    expect(buildDiagnosisPanel(diagnosis({ stages: done, moment: "ready", result }), "simulation").complete).toBe(false);
  });

  it("invites the player to go on asking only while the lead still answers", () => {
    expect(buildDiagnosisPanel(diagnosis({ stages: done, moment: "ready" }), "simulation").complete).toBe(true);
    expect(buildDiagnosisPanel(diagnosis({ stages: done, moment: "closed" }), "simulation").complete).toBe(false);
  });

  it("starts every idea with a capital letter, whoever wrote it", () => {
    expect(buildDiagnosisPanel(diagnosis(), "simulation", ["e ontem, como foi?"]).ideas).toEqual(["E ontem, como foi?"]);
    expect(buildDiagnosisPanel(diagnosis({ hints: [{ topic: "uso", question: "usa todo dia?" }] }), "simulation").ideas).toEqual(["Usa todo dia?"]);
  });
  it("never exposes ideas in the challenge, even if the server sent some", () => {
    expect(buildDiagnosisPanel(diagnosis(), "boss", ["E ontem?"])).toMatchObject({ ideas: [], complete: false });
  });

  it("starts from an empty diagnosis when the server has not sent one yet", () => {
    const empty = emptyDiagnosis("simulation");
    expect(empty).toMatchObject({ moment: "conversation", questions: 0, hints: [], result: null });
    expect(empty.stages.every((stage) => !stage.done)).toBe(true);
    expect(emptyDiagnosis("boss").submissionsLeft).toBe(1);
    expect(emptyDiagnosis("simulation").submissionsLeft).toBe(2);
  });
});

describe("diagnosis drawer transitions", () => {
  it.each([
    ["conversation", "ready", true],
    ["conversation", "closed", true],
    ["ready", "closed", true],
    ["ready", "conversation", false],
    ["closed", "conversation", false],
  ] as const)("moves from %s to %s and %s the drawer", (before, after, opens) => {
    expect(diagnosisDrawerTransition(before, after)).toBe(opens);
  });
});

describe("lead name", () => {
  it("uses the first name and nothing when the lead has no name yet", () => {
    expect(leadFirstName("  Bianca Souza ")).toBe("Bianca");
    expect(leadFirstName(null)).toBeNull();
    expect(leadFirstName("")).toBeNull();
  });
});

describe("the way to the offer", () => {
  const hints = [{ topic: "", question: "O que mais te atrapalha hoje?" }, { topic: "", question: "Para que você mais usa o que tem hoje?" }];
  // The conversation of 2026-12-27 that had no way out: the seller moved on to the offer with a stage still open.
  const talk = (seller: string, lead: string, over: Partial<AttemptDiagnosis> = {}, attempt: Partial<AttemptView> = {}) => missingStageNotices({
    ...buildSaleAttempt("problem"), diagnosis: diagnosis({ hints, ...over }), ...attempt,
    messages: [{ id: "o", role: "assistant", content: "Oi" }, { id: "s", role: "user", content: seller }, { id: "l", role: "assistant", content: lead }],
  });
  const asksForHelp = [expect.stringContaining("O que mais te atrapalha hoje?")];

  it.each([
    ["Eu ainda estou montando a proposta agora que aceitou.", "Ok, aguardo!"], ["Vou te mandar um orçamento, tá?", "Tá bom."], ["Podemos colocar um monitor também, o que acha?", "Acho legal! Quanto fica com o monitor?"],
  ])("tells a seller who is already on the offer what is missing and how to ask it: %s", (seller, lead) => expect(talk(seller, lead)).toEqual(asksForHelp));
  it("also tells one who has asked a lot without reaching a new stage", () => {
    expect(talk("Qual programa você usa?", "O Photoshop.", { questions: 5 })).toEqual(asksForHelp);
    expect(talk("Qual programa você usa?", "O Photoshop.", { questions: 3 })).toBeNull();
  });
  it("asks for the stage that is missing, and names only the missing ones", () => {
    const both = talk("Vou mandar a proposta.", "Tá.", { stages: [{ id: "today", done: false }, { id: "obstacle", done: false }] })!;
    expect(both[0]).toContain(hints[1].question);
    expect(talk("Vou mandar a proposta.", "Tá.")![0].length).toBeLessThan(both[0].length);
  });
  it("also tells it at level two, while the conversation is open", () => {
    const levelTwo = { levelId: 2 as const, sale: undefined };
    expect(talk("Posso te montar uma proposta completa?", "Antes disso, pode perguntar.", {}, levelTwo)).toEqual(asksForHelp);
    expect(talk("Qual programa você usa?", "O Photoshop.", {}, levelTwo)).toBeNull();
    expect(talk("Posso te montar uma proposta completa?", "Preciso sair.", { moment: "closed" }, levelTwo)).toBeNull();
  });
  it("says nothing right after the decision, in the challenge, at level five, in another moment or once every stage is told", () => {
    const seller = "Antes de te enviar a proposta quero entender o seu caso.";
    expect(talk(seller, "Pode perguntar.", { questions: 0 })).toBeNull();
    expect(talk(seller, "Ok.", {}, { phase: "boss" })).toBeNull();
    expect(talk(seller, "Ok.", {}, { levelId: 5 })).toBeNull();
    expect(talk(seller, "Ok.", {}, { status: "game_over" })).toBeNull();
    expect(talk(seller, "Ok.", {}, { sale: { moment: "offer", gate: null, offer: null } })).toBeNull();
    expect(talk(seller, "Ok.", { stages: [{ id: "today", done: true }, { id: "obstacle", done: true }] })).toBeNull();
  });
});
