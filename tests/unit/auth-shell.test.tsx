import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthShell } from "@/components/auth/auth-shell";

afterEach(cleanup);

describe("AuthShell", () => {
  it("exposes its form content and an accessible link to the home page", () => {
    render(<AuthShell><form aria-label="Autenticação"><button>Continuar</button></form></AuthShell>);

    expect(within(screen.getByRole("main")).getByRole("form", { name: "Autenticação" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continuar" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Página inicial" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
