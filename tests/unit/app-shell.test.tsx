import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/app-shell";
import { COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";

const { usePathname } = vi.hoisted(() => ({
  usePathname: vi.fn(() => "/dashboard"),
}));

vi.mock("next/navigation", () => ({ usePathname }));
vi.mock("@/actions/auth", () => ({ signOutAction: vi.fn() }));
beforeEach(() => usePathname.mockReturnValue("/dashboard"));

describe("AppShell", () => {
  it("keeps every application destination and the current-page marker", () => {
    render(<AppShell><main>Private content</main></AppShell>);
    expect(screen.getByRole("link", { name: "Página inicial" }).getAttribute("href")).toBe("/");
    const destinations = within(screen.getByRole("navigation")).getAllByRole("link");
    expect(destinations.map((link) => link.getAttribute("href")).sort()).toEqual([
      COMPANY_CONTEXT_PATH, "/dashboard", "/perfil", "/simulador",
    ]);
    expect(destinations.find((link) => link.getAttribute("aria-current") === "page")?.getAttribute("href")).toBe("/dashboard");
    expect(screen.getByRole("button", { name: "Sair" })).toHaveProperty("type", "submit");
    expect(screen.getByRole("main")).toBeTruthy();
  });

  it("updates only the current destination across private routes", () => {
    const { rerender } = render(<AppShell><main>Private content</main></AppShell>);
    for (const pathname of ["/dashboard", COMPANY_CONTEXT_PATH, "/simulador", "/perfil"]) {
      usePathname.mockReturnValue(pathname);
      rerender(<AppShell><main>Private content</main></AppShell>);
      const current = within(screen.getByRole("navigation")).getAllByRole("link")
        .filter((link) => link.getAttribute("aria-current") === "page");
      expect(current.map((link) => link.getAttribute("href"))).toEqual([pathname]);
    }
    usePathname.mockReturnValue("/unknown");
    rerender(<AppShell><main>Private content</main></AppShell>);
    expect(within(screen.getByRole("navigation")).getAllByRole("link").some((link) => link.hasAttribute("aria-current"))).toBe(false);
  });
});
