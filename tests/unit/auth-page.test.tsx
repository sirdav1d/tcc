import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import AuthPage from "@/app/(public)/auth/page";
import { AuthenticationRequiredError, AuthConfigurationError } from "@/lib/auth/current-user";
import { buildAdminActor, buildSdrActor } from "./support/actors";

const { getCurrentActor, redirect, redirectSignal } = vi.hoisted(() => ({
  getCurrentActor: vi.fn(), redirect: vi.fn(), redirectSignal: new Error("redirect"),
}));

vi.mock("@/lib/auth/current-user", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth/current-user")>(), getCurrentActor,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/navigation")>(), redirect,
}));

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentActor.mockRejectedValue(new AuthenticationRequiredError());
  redirect.mockImplementation(() => { throw redirectSignal; });
  vi.stubGlobal("IntersectionObserver", vi.fn(function () {
    return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("auth page navigation", () => {
  it.each([undefined, "signup", "recovery"])("redirects authenticated managers before rendering auth mode %s", async (mode) => {
    getCurrentActor.mockResolvedValueOnce(buildAdminActor());
    await expect(AuthPage({ searchParams: Promise.resolve({ mode, next: "https://untrusted.test" }) })).rejects.toBe(redirectSignal);
    expect(redirect).toHaveBeenCalledWith("/dashboard");
  });

  it("redirects authenticated sellers to their permitted area", async () => {
    getCurrentActor.mockResolvedValueOnce(buildSdrActor());
    await expect(AuthPage({})).rejects.toBe(redirectSignal);
    expect(redirect).toHaveBeenCalledWith("/simulador");
  });

  it("keeps the login available in local demo mode", async () => {
    getCurrentActor.mockResolvedValueOnce(buildAdminActor({ demoMode: true, supabaseUserId: null }));
    render(await AuthPage({}));
    expect(screen.getByRole("tab", { name: "Entrar" })).toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("keeps the login available when Supabase is not configured", async () => {
    getCurrentActor.mockRejectedValueOnce(new AuthConfigurationError());
    render(await AuthPage({}));
    expect(screen.getByRole("tab", { name: "Entrar" })).toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("propagates unexpected authentication failures", async () => {
    const error = new Error("Database unavailable");
    getCurrentActor.mockRejectedValueOnce(error);
    await expect(AuthPage({})).rejects.toBe(error);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("switches from the sign-up URL to sign-in on client navigation", async () => {
    const { rerender } = render(await AuthPage({ searchParams: Promise.resolve({ mode: "signup", next: "/simulador" }) }));
    expect(screen.getByLabelText("Nome completo")).toBeTruthy();
    rerender(await AuthPage({ searchParams: Promise.resolve({ next: "/simulador" }) }));
    expect(screen.queryByLabelText("Nome completo")).toBeNull();
    expect(screen.getByRole("tab", { name: "Entrar" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByDisplayValue("/simulador")).toBeTruthy();
  });
});

it.each(["recovery", "invalid", ["signup"], undefined])("validates mode input %j without a cast", async (mode) => {
  render(await AuthPage({ searchParams: Promise.resolve({ mode, next: ["/simulador", "/dashboard"] }) }));
  expect(screen.getByRole("tab", { selected: true }).getAttribute("data-state")).toBe("active");
  expect(screen.getByRole("tab", { name: mode === "recovery" ? "Recuperar senha" : "Entrar" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByDisplayValue("/simulador")).toBeTruthy();
});

it("announces recognized callback failures without echoing untrusted error input", async () => {
  const { rerender } = render(await AuthPage({ searchParams: Promise.resolve({ error: "callback", next: "/simulador" }) }));
  expect(toast.error).toHaveBeenCalledTimes(1);
  expect(screen.getByDisplayValue("/simulador")).toBeTruthy();
  rerender(await AuthPage({ searchParams: Promise.resolve({ error: "untrusted-content" }) }));
  expect(toast.error).toHaveBeenCalledTimes(1);
  expect(toast.error).not.toHaveBeenCalledWith("untrusted-content", expect.anything());
});
