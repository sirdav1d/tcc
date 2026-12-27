import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadLevelTwoMaterialAction } from "@/actions/level-two-material";
import { useLevelTwoMaterial } from "@/hooks/use-level-two-material";
import { WARMUPS } from "@/constants/warmups";

vi.mock("@/actions/level-two-material", () => ({ loadLevelTwoMaterialAction: vi.fn() }));
const load = vi.mocked(loadLevelTwoMaterialAction);
afterEach(() => vi.clearAllMocks());

describe("useLevelTwoMaterial", () => {
  it("does nothing for levels without company material", () => {
    const { result } = renderHook(() => useLevelTwoMaterial(null));
    expect(result.current.status).toBe("idle");
    expect(load).not.toHaveBeenCalled();
  });

  it("is loading until the company material arrives", async () => {
    const view = { levelId: 2 as const, source: "company" as const, questions: WARMUPS[2] };
    load.mockResolvedValue(view);
    const { result } = renderHook(() => useLevelTwoMaterial(2));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current).toEqual({ status: "ready", view }));
  });

  it("falls back to the generic view when loading fails", async () => {
    load.mockRejectedValue(new Error("network"));
    const { result } = renderHook(() => useLevelTwoMaterial(2));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current).toMatchObject({ status: "ready", view: { levelId: 2, source: "generic", questions: WARMUPS[2] } });
  });

  it("loads the material of the level it is given and never shows another level's view", async () => {
    const levelThree = { levelId: 3 as const, source: "generic" as const, questions: WARMUPS[3] };
    load.mockResolvedValue(levelThree);
    const { result, rerender } = renderHook(({ levelId }: { levelId: 2 | 3 }) => useLevelTwoMaterial(levelId), { initialProps: { levelId: 2 as 2 | 3 } });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ levelId: 3 });
    expect(load).toHaveBeenLastCalledWith(3);
    expect(result.current).toEqual({ status: "loading" });
    await waitFor(() => expect(result.current).toEqual({ status: "ready", view: levelThree }));
  });
});
