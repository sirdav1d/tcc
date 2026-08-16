import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
import { useSimulationSession } from "@/hooks/use-simulation-session";
import type { UserJourney } from "@/types/domain";

const journey: UserJourney = {
  id: "journey-1",
  userId: "user-1",
  currentLevel: 4,
  phase: "simulation",
  bossFightsUnlocked: {
    0: false,
    1: true,
    2: true,
    3: true,
    4: true,
    5: false,
  },
  recoveryWinsNeeded: 0,
  consecutiveSimulationWins: 0,
  completedLevels: [0, 1, 2, 3],
};

describe("useSimulationSession attempt lifecycle", () => {
  it("starts a new level with completely fresh attempt state", () => {
    const { result } = renderHook(() => useSimulationSession(journey));
    let previousSessionId = "";

    act(() => {
      result.current.setCrm((current) => ({ ...current, pain: "Rampagem lenta" }));
      result.current.setInput("Mensagem ainda não enviada");
      result.current.appendUserMessage("Mensagem da tentativa anterior");
      result.current.setPatience(19);
      result.current.setLastCrmTelemetry({ "old-session:pain": "Rampagem lenta" });
      previousSessionId = result.current.getOrCreateSessionId();
    });

    const nextJourney = {
      ...journey,
      currentLevel: 5 as const,
      phase: "briefing" as const,
    };

    act(() => {
      result.current.startNewAttempt(
        nextJourney,
        "Nova tentativa iniciada no Nível 5: O Fechamento."
      );
    });

    expect(result.current.levelId).toBe(5);
    expect(result.current.phase).toBe("briefing");
    expect(result.current.messages).toEqual([
      expect.objectContaining({ id: "intro", role: "assistant" }),
    ]);
    expect(result.current.input).toBe("");
    expect(result.current.patience).toBe(INITIAL_LEAD_PATIENCE);
    expect(result.current.crm).toMatchObject({
      company: "Acme B2B",
      contactName: "Marina Alves",
      pain: "",
      authority: "",
      timing: "",
    });
    expect(result.current.lastCrmTelemetry).toEqual({});
    expect(result.current.sessionId).not.toBe(previousSessionId);
    expect(result.current.sessionId).not.toBe("");
  });

  it("restarts the current level and phase with fresh attempt state", () => {
    const { result } = renderHook(() => useSimulationSession(journey));

    act(() => {
      result.current.setCrm((current) => ({ ...current, budget: "R$ 50 mil" }));
      result.current.setInput("rascunho");
      result.current.appendUserMessage("Mensagem da tentativa anterior");
      result.current.setPatience(8);
      result.current.setLastCrmTelemetry({ "old-session:budget": "R$ 50 mil" });
    });

    act(() => {
      result.current.restartSession();
    });

    expect(result.current.levelId).toBe(4);
    expect(result.current.phase).toBe("simulation");
    expect(result.current.crm.budget).toBe("");
    expect(result.current.input).toBe("");
    expect(result.current.lastCrmTelemetry).toEqual({});
    expect(result.current.patience).toBe(INITIAL_LEAD_PATIENCE);
    expect(result.current.messages).toEqual([
      expect.objectContaining({ id: "intro", role: "assistant" }),
    ]);
    expect(result.current.sessionId).not.toBe("");
  });

  it("applies normalized journey changes without clearing the active attempt", () => {
    const { result } = renderHook(() => useSimulationSession(journey));

    act(() => {
      result.current.setCrm((current) => ({ ...current, timing: "este trimestre" }));
      result.current.setInput("mensagem em andamento");
      result.current.appendUserMessage("pergunta inicial");
      result.current.appendStreamingToken("resposta parcial");
      result.current.applyJourney({
        ...journey,
        currentLevel: 0,
        phase: "boss",
      });
    });

    expect(result.current.levelId).toBe(1);
    expect(result.current.phase).toBe("briefing");
    expect(result.current.crm.timing).toBe("este trimestre");
    expect(result.current.input).toBe("mensagem em andamento");
    expect(result.current.messages.at(-1)).toMatchObject({
      id: "streaming",
      role: "assistant",
      content: "resposta parcial",
    });
  });

  it("removes a failed stream and finalizes a successful stream independently", () => {
    const { result } = renderHook(() => useSimulationSession(journey));

    act(() => {
      result.current.appendUserMessage("primeira tentativa");
      result.current.removeStreamingMessage();
    });

    expect(result.current.messages.some((message) => message.id === "streaming")).toBe(false);

    act(() => {
      result.current.appendUserMessage("segunda tentativa");
      result.current.replaceStreamingMessage("resposta final");
      result.current.completeStreamingMessage("resposta final");
    });

    expect(result.current.messages.at(-1)).toMatchObject({
      role: "assistant",
      content: "resposta final",
    });
    expect(result.current.messages.at(-1)?.id).not.toBe("streaming");
  });
});
