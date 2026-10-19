import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import AuthPage from "@/app/(public)/auth/page";

afterEach(cleanup);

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
