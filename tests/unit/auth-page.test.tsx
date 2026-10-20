import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AuthPage from "@/app/(public)/auth/page";

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", vi.fn(function () {
    return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("auth page navigation", () => {
  it("switches from the sign-up URL to sign-in on client navigation", async () => {
    const { rerender } = render(await AuthPage({ searchParams: Promise.resolve({ mode: "signup", next: "/sdr" }) }));
    expect(screen.getByLabelText("Nome completo")).toBeTruthy();
    rerender(await AuthPage({ searchParams: Promise.resolve({ next: "/sdr" }) }));
    expect(screen.queryByLabelText("Nome completo")).toBeNull();
    expect(screen.getByRole("tab", { name: "Entrar" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByDisplayValue("/sdr")).toBeTruthy();
  });
});

it.each(["recovery", "invalid", ["signup"], undefined])("validates mode input %j without a cast", async (mode) => {
  render(await AuthPage({ searchParams: Promise.resolve({ mode, next: ["/sdr", "/dashboard"] }) }));
  expect(screen.getByRole("tab", { selected: true }).getAttribute("data-state")).toBe("active");
  expect(screen.getByRole("tab", { name: mode === "recovery" ? "Recuperar senha" : "Entrar" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByDisplayValue("/sdr")).toBeTruthy();
});

it("announces recognized callback failures without echoing untrusted error input", async () => {
  const { rerender } = render(await AuthPage({ searchParams: Promise.resolve({ error: "callback", next: "/sdr" }) }));
  expect(screen.getByRole("alert")).toBe(document.activeElement);
  expect(screen.getByDisplayValue("/sdr")).toBeTruthy();
  rerender(await AuthPage({ searchParams: Promise.resolve({ error: "untrusted-content" }) }));
  expect(screen.queryByRole("alert")).toBeNull();
});
