import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useManagerModuleNavigation } from "@/hooks/use-manager-module-navigation";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";

const { change } = vi.hoisted(() => ({ change: vi.fn() }));
vi.mock("@/actions/game", () => ({ setPhaseAction: change }));
beforeEach(() => change.mockReset());

function setup() {
  const journey = buildJourney({ currentLevel: 5, phase: "simulation", version: 3 });
  const snapshot = { journey, attempt: buildAttempt(), draft: { sessionId: "draft", fields: {} }, message: "" };
  const read = vi.fn(() => snapshot);
  const active = { read, hydrate: vi.fn(), prepareDeparture: vi.fn(async () => {}), isBusy: vi.fn(() => false) };
  const onChanged = vi.fn();
  const hook = renderHook(() => useManagerModuleNavigation(journey, { current: active }, onChanged));
  const origin = document.createElement("button");
  return { ...hook, active, snapshot, onChanged, origin };
}

describe("manager module navigation", () => {
  it("opens the module at its top, however far down the catalog was", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const state = setup();
    act(() => state.result.current.openModule(5, state.origin));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });

  it("can return to the current streaming attempt without starting another operation", () => {
    const state = setup();
    state.active.isBusy.mockReturnValue(true);
    act(() => state.result.current.openModule(5, state.origin));
    expect(state.result.current.isCatalogOpen).toBe(false);
    expect(change).not.toHaveBeenCalled();
  });

  it("blocks switching modules during a conversation operation", () => {
    const state = setup();
    state.active.isBusy.mockReturnValue(true);
    act(() => state.result.current.openModule(4, state.origin));
    expect(state.result.current.isCatalogOpen).toBe(true);
    expect(state.result.current.error).toBeTruthy();
    expect(state.active.prepareDeparture).not.toHaveBeenCalled();
    expect(change).not.toHaveBeenCalled();
  });

  it("reads the latest authority after CRM confirmation before changing modules", async () => {
    const state = setup();
    state.active.prepareDeparture.mockImplementation(async () => {
      state.active.read.mockReturnValue({ ...state.snapshot, journey: { ...state.snapshot.journey, version: 9 } });
    });
    const next = { ...state.snapshot.journey, currentLevel: 4, phase: "briefing", version: 10 };
    change.mockResolvedValue({ ok: true, journey: next });
    await act(async () => state.result.current.openModule(4, state.origin));
    await waitFor(() => expect(state.result.current.pending).toBe(false));
    expect(change).toHaveBeenCalledWith({ action: "set-phase", levelId: 4, phase: "briefing", expectedJourneyVersion: 9, adminOverride: true });
    expect(state.onChanged).toHaveBeenCalledWith(next);
    expect(state.result.current.isCatalogOpen).toBe(false);
  });

  it("adopts a rejected transition's authoritative journey while staying in the catalog", async () => {
    const state = setup();
    const next = { ...state.snapshot.journey, version: 8 };
    change.mockResolvedValue({ ok: false, error: "Conflito de versão", journey: next });
    await act(async () => state.result.current.openModule(4, state.origin));
    await waitFor(() => expect(state.result.current.pending).toBe(false));
    expect(state.onChanged).toHaveBeenCalledWith(next);
    expect(state.result.current.isCatalogOpen).toBe(true);
    expect(state.result.current.error).toBeTruthy();
  });
});
