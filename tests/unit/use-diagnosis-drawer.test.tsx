import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDiagnosisDrawer } from "@/hooks/use-diagnosis-drawer";
import type { ConversationMoment } from "@/types/pedagogy";

function setup(initial: ConversationMoment | null) {
  return renderHook(({ moment }: { moment: ConversationMoment | null }) => useDiagnosisDrawer(moment), { initialProps: { moment: initial } });
}

describe("diagnosis drawer opening", () => {
  it("opens on its own when the game releases the diagnosis", () => {
    const { result, rerender } = setup("conversation");
    expect(result.current[0]).toBe(false);
    rerender({ moment: "ready" });
    expect(result.current[0]).toBe(true);
  });

  it("stays closed after the player closes it while the conversation goes on", () => {
    const { result, rerender } = setup("conversation");
    rerender({ moment: "ready" });
    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
  });

  it("reopens for good when the tenth question ends the conversation", () => {
    const { result, rerender } = setup("ready");
    expect(result.current[0]).toBe(false);
    rerender({ moment: "closed" });
    expect(result.current[0]).toBe(true);
  });

  it("opens right away on a reloaded attempt whose conversation is already closed", () => {
    expect(setup("closed").result.current[0]).toBe(true);
  });

  it("closes again when the attempt goes back to the conversation", () => {
    const { result, rerender } = setup("closed");
    rerender({ moment: "conversation" });
    expect(result.current[0]).toBe(false);
  });
});
