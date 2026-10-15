import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useStartSimulationAttempt } from "@/hooks/use-start-simulation-attempt";
import { buildJourney } from "./support/simulation";
import { buildAttempt } from "./support/attempt";
const mocks = vi.hoisted(() => ({ start: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/actions/simulation", () => ({ startSimulationAttemptAction: mocks.start }));
beforeEach(() => vi.clearAllMocks());
it("keeps preparation unable to start an arena attempt", async () => {
  const { result } = renderHook(() => useStartSimulationAttempt(buildJourney({ phase: "briefing" }), () => undefined));
  await act(() => result.current.start());
  expect(result.current.ready).toBe(false); expect(mocks.start).not.toHaveBeenCalled();
});
it("reuses the same request after lost connectivity and exposes the confirmed attempt", async () => {
  let received: unknown;
  mocks.start.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ok: true, attempt: buildAttempt() });
  const { result } = renderHook(() => useStartSimulationAttempt(buildJourney({ phase: "simulation", version: 7 }), value => { received = value; }));
  await act(() => result.current.start()); expect(result.current.error).not.toBe("");
  await act(() => result.current.start()); expect(received).toEqual(buildAttempt());
  expect(mocks.start.mock.calls[1][0]).toEqual(mocks.start.mock.calls[0][0]);
  expect(mocks.start.mock.calls[0][0]).toMatchObject({ expectedJourneyVersion: 7, phase: "simulation" });
});
it("refreshes stale server authority after a rejected start", async () => {
  mocks.start.mockResolvedValue({ ok: false });
  const { result } = renderHook(() => useStartSimulationAttempt(buildJourney({ phase: "boss" }), () => undefined));
  await act(() => result.current.start());
  expect(mocks.refresh).toHaveBeenCalledOnce(); expect(result.current.error).not.toBe(""); expect(result.current.pending).toBe(false);
});
it.each(["rejected", "uncertain"])("renews a %s request when newer authority supersedes it", async (outcome) => {
  mocks.start.mockImplementationOnce(() => outcome === "uncertain" ? Promise.reject(new Error("offline")) : Promise.resolve({ ok: false }))
    .mockResolvedValueOnce({ ok: true, attempt: buildAttempt() });
  const { result, rerender } = renderHook(({ version }) => useStartSimulationAttempt(buildJourney({ phase: "simulation", version }), () => undefined), { initialProps: { version: 7 } });
  await act(() => result.current.start()); const first = mocks.start.mock.calls[0][0];
  rerender({ version: 8 }); await act(() => result.current.start());
  expect(mocks.start.mock.calls[1][0]).toMatchObject({ expectedJourneyVersion: 8, phase: "simulation" });
  expect(mocks.start.mock.calls[1][0].requestId).not.toBe(first.requestId);
});
it("ignores a delayed successful response after its start screen unmounts", async () => {
  let complete!: (value: unknown) => void;
  let received: unknown;
  mocks.start.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  const { result, unmount } = renderHook(() => useStartSimulationAttempt(buildJourney({ phase: "simulation", version: 7 }), value => { received = value; }));
  act(() => result.current.start()); unmount();
  await act(async () => complete({ ok: true, attempt: buildAttempt() }));
  expect(received).toBeUndefined();
});
