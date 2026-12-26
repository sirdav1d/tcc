import { describe, expect, it } from "vitest";
import { EMPTY_DIAGNOSIS_PROGRESS, advanceConversation, isPresentation, leadTexts, recordSubmission, diagnosisNotice } from "@/helpers/game/diagnosis-turn";
import { leadCase } from "./support/lead-case";
import type { DiagnosisReview, DiagnosisProgress, ToldClue } from "@/types/pedagogy";

const told = (...ids: string[]): ToldClue[] => ids.map((clueId) => ({ clueId, quote: "trecho" }));
const review = (overrides: Partial<DiagnosisReview> = {}): DiagnosisReview => ({
  approved: false, problem: "conclusion", supports: [], invented: null, missedStage: null, ...overrides,
});
const approved = review({ approved: true, problem: null });
const progress = (overrides: Partial<DiagnosisProgress> = {}): DiagnosisProgress => ({ ...EMPTY_DIAGNOSIS_PROGRESS, ...overrides });

describe("conversation progress", () => {
  it("does not count the presentation as a question", () => {
    const step = advanceConversation({ progress: progress(), leadCase, told: [], presentation: true });
    expect(step.progress.questions).toBe(0);
    expect(step.progress.moment).toBe("conversation");
  });

  it("counts each seller message after the presentation and keeps told clues", () => {
    const first = advanceConversation({ progress: progress(), leadCase, told: told("today-1"), presentation: false });
    const second = advanceConversation({ progress: first.progress, leadCase, told: told("today-1", "obstacle-1"), presentation: false });
    expect(second.progress.questions).toBe(2);
    expect(second.progress.toldClues.map((clue) => clue.clueId)).toEqual(["today-1", "obstacle-1"]);
  });

  it("opens the diagnosis when every stage has a decisive clue, with the ready closing", () => {
    const step = advanceConversation({ progress: progress({ questions: 3, toldClues: told("today-1", "today-2", "obstacle-1") }), leadCase, told: told("goal-1"), presentation: false });
    expect(step.progress.moment).toBe("ready");
    expect(step.closing).toBe("ready");
    expect(step.completed).toEqual(["today", "obstacle", "goal"]);
  });

  it("does not repeat the closing once the conversation is ready", () => {
    const step = advanceConversation({ progress: progress({ moment: "ready", questions: 4, toldClues: told("today-1", "today-2", "obstacle-1", "goal-1") }), leadCase, told: [], presentation: false });
    expect(step.closing).toBeNull();
  });

  it("closes the conversation on the tenth question even with stages missing", () => {
    const step = advanceConversation({ progress: progress({ questions: 9 }), leadCase, told: [], presentation: false });
    expect(step.progress.moment).toBe("closed");
    expect(step.closing).toBe("closed");
  });

  it("does not complete a stage with a secondary clue alone", () => {
    const step = advanceConversation({ progress: progress(), leadCase, told: told("obstacle-2"), presentation: false });
    expect(step.completed).toEqual([]);
  });
});

describe("history reading", () => {
  it("reads the presentation from the absence of seller messages", () => {
    expect(isPresentation([{ role: "assistant", content: "Oi" }])).toBe(true);
    expect(isPresentation([{ role: "assistant", content: "Oi" }, { role: "user", content: "Olá" }])).toBe(false);
  });

  it("separates the opening from the lead's later replies", () => {
    expect(leadTexts([{ role: "assistant", content: "abertura" }, { role: "user", content: "Olá" }, { role: "assistant", content: "resposta" }]))
      .toEqual({ opening: "abertura", replies: ["resposta"] });
  });
});

describe("submission verdict", () => {
  it("approves at once and clears the notice", () => {
    const result = recordSubmission(progress({ notice: "antes" }), { text: "texto", review: approved, comment: "bom", phase: "simulation", leadName: "Bianca Cardoso" });
    expect(result).toMatchObject({ approved: true, lost: false });
    expect(result.progress.notice).toBeNull();
    expect(result.progress.submissions).toHaveLength(1);
  });

  it("keeps a second chance in the simulation with a notice", () => {
    const result = recordSubmission(progress(), { text: "texto", review: review({ missedStage: "obstacle" }), comment: "", phase: "simulation", leadName: "Bianca Cardoso" });
    expect(result).toMatchObject({ approved: false, lost: false });
    expect(result.progress.notice).toContain("o que atrapalha");
  });

  it("loses on the second rejected submission of the simulation", () => {
    const once = recordSubmission(progress(), { text: "a", review: review(), comment: "", phase: "simulation", leadName: "Bianca" });
    const twice = recordSubmission(once.progress, { text: "b", review: review(), comment: "", phase: "simulation", leadName: "Bianca" });
    expect(twice).toMatchObject({ approved: false, lost: true });
  });

  it.each([["conclusion", null], ["invented", "ela tem 40 pessoas"], ["support", null]] as const)("says why the attempt was lost by %s, without asking for another submission", (problem, invented) => {
    const input = { text: "a", review: review({ problem, invented }), comment: "", leadName: "Bianca Souza" };
    const lost = recordSubmission(progress(), { ...input, phase: "boss" }).progress.notice;
    expect(lost).toContain("Bianca");
    expect(lost).not.toBe(recordSubmission(progress(), { ...input, phase: "simulation" }).progress.notice);
  });

  it("loses the challenge on its only submission", () => {
    const result = recordSubmission(progress(), { text: "a", review: review(), comment: "", phase: "boss", leadName: "Bianca" });
    expect(result.lost).toBe(true);
  });
});

describe("notices", () => {
  it("names the first name only and never the answer", () => {
    expect(diagnosisNotice(review({ missedStage: "goal" }), "Bianca Cardoso")).toBe("Ainda não é disso que Bianca precisa. Releia o que Bianca contou sobre: o objetivo.");
  });

  it("points at the invented sentence", () => {
    expect(diagnosisNotice(review({ problem: "invented", invented: "ela tem uma equipe de 40" }), "Bianca Cardoso"))
      .toBe("Bianca não disse isto: “ela tem uma equipe de 40”. Tire esse trecho do diagnóstico.");
  });

  it("does not carry the full stop of the invented sentence into the notice", () => {
    expect(diagnosisNotice(review({ problem: "invented", invented: "ela perdeu dois clientes." }), "Bianca")).toContain("“ela perdeu dois clientes”.");
  });

  it("asks for two things the lead said", () => {
    expect(diagnosisNotice(review({ problem: "support" }), "Bianca Cardoso"))
      .toBe("Você entendeu do que Bianca precisa. Agora cite pelo menos duas coisas que Bianca contou.");
  });
});
