import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DIAGNOSIS_DRAWER_DELAY_MS } from "@/constants/simulation";
import { useDiagnosisDrawer } from "@/hooks/use-diagnosis-drawer";
import type { ConversationMoment } from "@/types/pedagogy";

type Props = { moment: ConversationMoment | null; typing?: boolean };
const setup = (initial: Props["moment"]) => renderHook(({ moment, typing }: Props) => useDiagnosisDrawer(moment, typing), { initialProps: { moment: initial } as Props });
const readLastMessage = () => act(() => vi.advanceTimersByTime(DIAGNOSIS_DRAWER_DELAY_MS));

describe("diagnosis drawer opening", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("opens on its own when the game releases the diagnosis, after the time to read the last message", () => {
    const { result, rerender } = setup("conversation");
    rerender({ moment: "ready" });
    act(() => vi.advanceTimersByTime(DIAGNOSIS_DRAWER_DELAY_MS - 1));
    expect(result.current).toMatchObject({ open: false, waiting: true });
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toMatchObject({ open: true, waiting: false });
  });

  it("leaves the field to a player who starts another message before it opens", () => {
    const { result, rerender } = setup("conversation");
    rerender({ moment: "ready" });
    rerender({ moment: "ready", typing: true });
    readLastMessage();
    expect(result.current).toMatchObject({ open: false, waiting: false });
  });

  it("stays closed after the player closes it while the conversation goes on", () => {
    const { result, rerender } = setup("conversation");
    rerender({ moment: "ready" });
    readLastMessage();
    act(() => result.current.setOpen(false));
    readLastMessage();
    expect(result.current.open).toBe(false);
  });

  it("reopens for good when the tenth question ends the conversation, whatever is in the field", () => {
    const { result, rerender } = setup("ready");
    expect(result.current.open).toBe(false);
    rerender({ moment: "closed", typing: true });
    readLastMessage();
    expect(result.current.open).toBe(true);
  });

  it("opens right away on a reloaded attempt whose conversation is already closed", () => {
    expect(setup("closed").result.current.open).toBe(true);
  });

  it("closes again when the attempt goes back to the conversation, and does not open later", () => {
    const { result, rerender } = setup("conversation");
    rerender({ moment: "ready" });
    rerender({ moment: "conversation" });
    readLastMessage();
    expect(result.current).toMatchObject({ open: false, waiting: false });
  });
});
