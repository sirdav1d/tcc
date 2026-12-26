import { describe, expect, it } from "vitest";
import {
  buildDiagnosisPanel,
  diagnosisDrawerTransition,
  emptyDiagnosis,
  leadFirstName,
} from "@/helpers/game/level-two-progress";
import type { AttemptDiagnosis } from "@/types/simulation";

function diagnosis(overrides: Partial<AttemptDiagnosis> = {}): AttemptDiagnosis {
  return {
    moment: "conversation", questions: 3, submissionsLeft: 2, notice: null, draft: null, result: null,
    stages: [{ id: "today", done: true }, { id: "obstacle", done: false }, { id: "goal", done: false }],
    hints: [{ topic: "frequência de uso", question: "Usa todo dia?" }, { topic: "jogos", question: "Quais jogos?" }],
    ...overrides,
  };
}

describe("level two diagnosis panel", () => {
  it("marks each stage as done only when the server says so, in method order", () => {
    const panel = buildDiagnosisPanel(diagnosis(), "simulation");
    expect(panel.stages.map(({ id, done }) => [id, done])).toEqual([["today", true], ["obstacle", false], ["goal", false]]);
  });

  const done = [{ id: "today" as const, done: true }, { id: "obstacle" as const, done: true }, { id: "goal" as const, done: true }];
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
