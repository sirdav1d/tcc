import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadLevelTwoMaterialAction } from "@/actions/level-two-material";
import { useLevelTwoMaterial } from "@/hooks/use-level-two-material";
import { WARMUPS } from "@/constants/warmups";

vi.mock("@/actions/level-two-material", () => ({ loadLevelTwoMaterialAction: vi.fn() }));
const load = vi.mocked(loadLevelTwoMaterialAction);
afterEach(() => vi.clearAllMocks());

describe("useLevelTwoMaterial", () => {
  it("does nothing for other levels", () => {
    const { result } = renderHook(() => useLevelTwoMaterial(false));
    expect(result.current.status).toBe("idle");
    expect(load).not.toHaveBeenCalled();
  });

  it("is loading until the company material arrives", async () => {
    const view = { source: "company" as const, example: { opening: "Oi!", investigatingQuestion: "Quais?", rushedOffer: "Proposta?" }, questions: WARMUPS[2] };
    load.mockResolvedValue(view);
    const { result } = renderHook(() => useLevelTwoMaterial(true));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current).toEqual({ status: "ready", view }));
  });

  it("falls back to the generic view when loading fails", async () => {
    load.mockRejectedValue(new Error("network"));
    const { result } = renderHook(() => useLevelTwoMaterial(true));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current).toMatchObject({ status: "ready", view: { source: "generic", questions: WARMUPS[2] } });
  });
});
