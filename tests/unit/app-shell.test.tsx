import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/app-shell";

const { usePathname } = vi.hoisted(() => ({
  usePathname: vi.fn(() => "/dashboard"),
}));

vi.mock("next/navigation", () => ({ usePathname }));
vi.mock("@/actions/auth", () => ({ signOutAction: vi.fn() }));

describe("AppShell", () => {
  it("keeps all application destinations, the brand and logout", () => {
    render(
      <AppShell>
        <p>Conteúdo privado</p>
      </AppShell>,
    );

    expect(screen.getByRole("link", { name: "Página inicial" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "Performance" }).getAttribute("href")).toBe(
      "/dashboard",
    );
    expect(screen.getByRole("link", { name: "Método" }).getAttribute("href")).toBe(
      "/dashboard/configuracao",
    );
    expect(screen.getByRole("link", { name: "Simulador" }).getAttribute("href")).toBe(
      "/sdr",
    );
    expect(screen.getByRole("link", { name: "Validação" }).getAttribute("href")).toBe(
      "/validacao-tam",
    );
    expect(
      screen.getByRole("link", { name: "Performance" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(screen.getByRole("button", { name: "Sair" })).toBeTruthy();
  });
});
