import { act, render, renderHook, screen } from "@testing-library/react";
import { Suspense, use, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AfterLoader } from "@/components/brand/after-loader";
import { BrandLoader } from "@/components/brand/brand-loader";
import { BRAND_LOADER_CYCLE_MS as CYCLE } from "@/constants/brand";
import { restOfLoaderCycle } from "@/helpers/loader-cycle";
import { useWholeLoader } from "@/hooks/use-loader-cycle";

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("the rest of the loader's trip", () => {
  it("always ends with the trip, however many there were", () => {
    for (const elapsed of [0, 200, CYCLE - 1, CYCLE + 500, 3 * CYCLE - 10]) expect((elapsed + restOfLoaderCycle(elapsed)) % CYCLE).toBe(0);
    expect(restOfLoaderCycle(0)).toBe(CYCLE);
  });
  it("does not start another trip for a few milliseconds", () => expect(restOfLoaderCycle(CYCLE + 40)).toBe(0));
});

describe("loading screens", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  function Overlay({ pending }: { pending: boolean }) {
    return useWholeLoader(pending) ? <BrandLoader label="Entrando" /> : <p>pronto</p>;
  }
  it("keeps the loader until the end of the trip that was going on when the wait was over", async () => {
    const { rerender } = render(<Overlay pending />);
    await pass(300);
    rerender(<Overlay pending={false} />);
    await pass(CYCLE - 301);
    expect(screen.queryByRole("status")).not.toBeNull();
    await pass(1);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("pronto")).toBeTruthy();
  });
  it("shows nothing when there was no wait", () => expect(renderHook(() => useWholeLoader(false)).result.current).toBe(false));
  it("does not hold a loader that stands still, for who prefers less motion", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const { rerender } = render(<Overlay pending />);
    rerender(<Overlay pending={false} />);
    await pass(0);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("holds the page that has just loaded, with the same loader on the screen", async () => {
    let arrive!: () => void;
    const data = new Promise<void>((resolve) => { arrive = resolve; });
    const Page = () => { use(data); return <AfterLoader><p>página</p></AfterLoader>; };
    await act(async () => { render(<Suspense fallback={<BrandLoader label="Carregando" />}><Page /></Suspense>); });
    const loader = screen.getByRole("status");
    await pass(400);
    await act(async () => arrive());
    await pass(CYCLE - 500);
    expect(screen.getByRole("status")).toBe(loader);
    expect(screen.queryByText("página")).toBeNull();
    await pass(200);
    expect(screen.getByText("página")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });
  it("does not hold a page that had no loader before it", async () => {
    const Page = () => { const [name] = useState("direta"); return <AfterLoader><p>{name}</p></AfterLoader>; };
    await act(async () => { render(<Suspense fallback={<p>nunca</p>}><Page /></Suspense>); });
    expect(screen.getByText("direta")).toBeTruthy();
  });
});
