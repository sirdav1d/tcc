import { describe, expect, it } from "vitest";
import { getSimulationOutcome, getUnlockProgress, playerVisibleTurn } from "@/helpers/simulation/outcome";
import { buildAttempt } from "./support/attempt";
import { buildJourney, buildSimulationEvaluation } from "./support/simulation";

describe("simulation outcome authority", () => {
  it.each([0, 480_000])("keeps an active attempt open regardless of active time %i", (activeElapsedMs) => {
    expect(getSimulationOutcome(buildAttempt({ activeElapsedMs }), buildJourney())).toBeNull();
  });

  it.each(["simulation", "boss"] as const)("never treats an abandoned %s as a win or loss", (phase) => {
    const outcome = getSimulationOutcome(buildAttempt({ levelId: 4, status: "abandoned", phase }), buildJourney({ completedLevels: [4], currentLevel: 5 }));
    expect(outcome).toMatchObject({ kind: "abandoned", bossUnlocked: false, nextLevel: null, recovery: null });
  });

  it.each([
    { phase: "simulation", kind: "loss" },
    { phase: "boss", kind: "boss_loss" },
  ] as const)("uses the confirmed game_over state for $phase", ({ phase, kind }) => {
    const outcome = getSimulationOutcome(buildAttempt({ status: "game_over", phase }), buildJourney({ recoveryWinsNeeded: 2, consecutiveSimulationWins: 0 }));
    expect(outcome).toMatchObject({ kind, nextLevel: null, recovery: { wins: 0, required: 2, remaining: 2 } });
  });

  it("only reports an unlocked challenge when the journey confirms it", () => {
    const attempt = buildAttempt({ levelId: 4, status: "completed" });
    expect(getSimulationOutcome(attempt, buildJourney({ currentLevel: 5 }))).toMatchObject({ kind: "won", bossUnlocked: false, nextLevel: null });
    expect(getSimulationOutcome(attempt, buildJourney({ currentLevel: 4, phase: "simulation", bossFightsUnlocked: { 0: false, 1: false, 2: false, 3: false, 4: true, 5: false } }))).toMatchObject({ kind: "won", bossUnlocked: true });
  });

  it.each([
    { currentLevel: 5, phase: "simulation" },
    { currentLevel: 4, phase: "briefing" },
    { currentLevel: 4, phase: "boss" },
  ] as const)("does not send a delayed completed simulation into the challenge at $currentLevel/$phase", ({ currentLevel, phase }) => {
    const journey = buildJourney({ currentLevel, phase, bossFightsUnlocked: { 0: false, 1: false, 2: false, 3: false, 4: true, 5: true } });
    expect(getSimulationOutcome(buildAttempt({ levelId: 4, status: "completed" }), journey)).toMatchObject({ kind: "won", bossUnlocked: false, nextLevel: null });
  });

  it("preserves the recovery requirement after a completed simulation", () => {
    expect(getSimulationOutcome(buildAttempt({ status: "completed" }), buildJourney({ recoveryWinsNeeded: 1, consecutiveSimulationWins: 1, bossFightsUnlocked: { 0: false, 1: false, 2: false, 3: false, 4: true, 5: false } }))).toMatchObject({
      kind: "recovery", bossUnlocked: false, nextLevel: null, recovery: { wins: 1, required: 2, remaining: 1 },
    });
  });

  it("does not invent level completion even when the journey is ahead", () => {
    expect(getSimulationOutcome(buildAttempt({ levelId: 4, status: "completed", phase: "boss" }), buildJourney({ currentLevel: 5, completedLevels: [1, 2, 3] }))).toMatchObject({
      kind: "attempt_complete", nextLevel: null,
    });
  });

  it.each([
    { currentLevel: 4, nextLevel: null },
    { currentLevel: 5, nextLevel: 5 },
  ] as const)("only exposes the confirmed next level with currentLevel $currentLevel", ({ currentLevel, nextLevel }) => {
    expect(getSimulationOutcome(buildAttempt({ levelId: 4, status: "completed", phase: "boss" }), buildJourney({ currentLevel, completedLevels: [4] }))).toMatchObject({
      kind: "level_complete", nextLevel,
    });
  });

  it("requires both the final boss and its completion record for track completion", () => {
    const journey = buildJourney({ currentLevel: 5, completedLevels: [5] });
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "boss", levelId: 5 }), journey)).toMatchObject({ kind: "track_complete", nextLevel: null });
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "simulation", levelId: 5 }), journey)?.kind).toBe("won");
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "boss", levelId: 4 }), buildJourney({ currentLevel: 5, completedLevels: [4, 5] }))?.kind).toBe("level_complete");
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "boss", levelId: 5 }), buildJourney({ currentLevel: 5 }))?.kind).toBe("attempt_complete");
  });

  it.each([[1, { wins: 1, required: 4, remaining: 3 }], [7, { wins: 3, required: 4, remaining: 1 }]] as const)("com %i vitórias, informa quanto falta para o desafio do nível 1", (consecutiveSimulationWins, progress) => {
    const journey = buildJourney({ currentLevel: 1, phase: "simulation", consecutiveSimulationWins });
    expect(getSimulationOutcome(buildAttempt({ levelId: 1, status: "completed" }), journey)).toMatchObject({ kind: "won", bossUnlocked: false, practice: progress });
  });

  it("informa que o nível 2 exige quatro vitórias e mostra o progresso com uma", () => {
    const journey = buildJourney({ currentLevel: 2, phase: "simulation", consecutiveSimulationWins: 1 });
    expect(getUnlockProgress(journey, 2)).toEqual({ wins: 1, required: 4, remaining: 3 });
    expect(getSimulationOutcome(buildAttempt({ levelId: 2, status: "completed" }), journey)).toMatchObject({ kind: "won", bossUnlocked: false, practice: { wins: 1, required: 4, remaining: 3 } });
  });

  it("não informa progresso quando o desafio está liberado ou em recuperação", () => {
    const base = { currentLevel: 1, phase: "simulation", consecutiveSimulationWins: 1 } as const;
    expect(getUnlockProgress(buildJourney({ ...base, bossFightsUnlocked: { ...buildJourney().bossFightsUnlocked, 1: true } }), 1)).toBeNull();
    expect(getUnlockProgress(buildJourney({ ...base, recoveryWinsNeeded: 1 }), 1)).toBeNull();
  });
});

describe("what the browser receives in the level two conversation", () => {
  const result = (status: "active" | "game_over", messages: Array<{ id: string; role: "user" | "assistant"; content: string }>, leadReplyText: string) => ({
    requestId: "request", attempt: buildAttempt({ levelId: 2, phase: "simulation", status, messages }), journey: buildJourney({ currentLevel: 2 }),
    evaluation: buildSimulationEvaluation({ leadReplyText, feedback: "Diagnóstico com aviso" }),
  });

  it("hides the judge comment while the attempt is active, because it was never said in the conversation", () => {
    const visible = playerVisibleTurn(result("active", [{ id: "a", role: "assistant", content: "Oi" }], "Você percebeu o problema."));
    expect(visible.evaluation.leadReplyText).toBe("");
    expect(visible.evaluation.feedback).toBe("Diagnóstico com aviso");
  });

  it("keeps the lead's line when the conversation already shows it", () => {
    const visible = playerVisibleTurn(result("active", [{ id: "a", role: "assistant", content: "Já formatei." }], "Já formatei."));
    expect(visible.evaluation.leadReplyText).toBe("Já formatei.");
  });

  it("shows the judge comment once the attempt has ended", () => {
    const visible = playerVisibleTurn(result("game_over", [], "Você percebeu o problema."));
    expect(visible.evaluation.leadReplyText).toBe("Você percebeu o problema.");
  });
});

describe("what the browser learns from a turn of a challenge", () => {
  const told = { feedback: "Verba dentro do perfil.", evidenceIds: ["a"], failureCodes: ["missed:budget", "violated:confrontation"], disclosedFactIds: ["budget"], disclosures: [{ factId: "budget", quote: "R$ 600" }] };
  const turnOf = (levelId: 1 | 4 | 5, attempt: object) => playerVisibleTurn({
    requestId: "request", attempt: buildAttempt({ levelId, phase: "boss", status: "active", ...attempt }), journey: buildJourney(), evaluation: { ...buildSimulationEvaluation(), ...told },
  }).evaluation;

  it.each([1, 4] as const)("hides who the lead is during the challenge of level %s", (levelId) => {
    const visible = turnOf(levelId, {});
    expect(visible).toMatchObject({ feedback: "", evidenceIds: [], failureCodes: ["violated:confrontation"] });
    for (const key of ["intents", "disclosedFactIds", "disclosures"]) expect(visible).not.toHaveProperty(key);
  });
  it("hides it in the simulation of level five too, which gives no help", () => {
    const visible = turnOf(5, { phase: "simulation" });
    expect(visible).toMatchObject({ feedback: "", evidenceIds: [], failureCodes: ["violated:confrontation"] });
    for (const key of ["intents", "disclosedFactIds", "disclosures", "levelTwo"]) expect(visible).not.toHaveProperty(key);
    expect(turnOf(4, { phase: "simulation" })).toMatchObject(told);
  });
  it("tells everything once the challenge has ended", () => {
    expect(turnOf(4, { status: "game_over" })).toMatchObject(told);
  });
});
