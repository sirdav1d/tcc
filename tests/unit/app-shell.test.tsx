import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/app-shell";
import { TooltipProvider } from "@/components/ui/tooltip";

const { usePathname } = vi.hoisted(() => ({
  usePathname: vi.fn(() => "/dashboard"),
}));

vi.mock("next/navigation", () => ({ usePathname }));
vi.mock("@/actions/auth", () => ({ signOutAction: vi.fn() }));

beforeEach(() => {
  usePathname.mockReturnValue("/dashboard");
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});

afterEach(() => vi.unstubAllGlobals());

describe("AppShell", () => {
  it("updates the single page heading in the banner when navigating across private routes", () => {
    const shell = <TooltipProvider><AppShell><main>Conteúdo privado</main></AppShell></TooltipProvider>;
    const { rerender } = render(shell);
    let previousTitle = "";
    for (const pathname of ["/dashboard", "/dashboard/configuracao", "/sdr", "/perfil"]) {
      usePathname.mockReturnValue(pathname);
      rerender(<TooltipProvider><AppShell><main>Conteúdo privado</main></AppShell></TooltipProvider>);
      const title = within(screen.getByRole("banner")).getByRole("heading", { level: 1 });
      expect(title.textContent).toBeTruthy();
      expect(title.textContent).not.toBe(previousTitle);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      previousTitle = title.textContent!;
    }
    usePathname.mockReturnValue("/unknown");
    rerender(<TooltipProvider><AppShell><main>Conteúdo privado</main></AppShell></TooltipProvider>);
    expect(within(screen.getByRole("banner")).queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("closes mobile navigation with Escape and restores focus to the toggle", async () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    render(<TooltipProvider><AppShell><main>Conteúdo privado</main></AppShell></TooltipProvider>);
    const toggle = screen.getByRole("button", { name: "Alternar navegação" });
    toggle.focus();
    fireEvent.click(toggle);
    const drawer = await screen.findByRole("dialog", { name: "Menu principal" });
    fireEvent.keyDown(drawer, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(toggle));
  });

  it("keeps all application destinations, the brand and logout", () => {
    render(
      <TooltipProvider><AppShell>
        <p>Conteúdo privado</p>
      </AppShell></TooltipProvider>,
    );

    expect(screen.getByText("Serious Game SDR")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Performance" }).getAttribute("href")).toBe(
      "/dashboard",
    );
    expect(screen.getAllByRole("link").some((link) => link.getAttribute("href") === "/dashboard/configuracao")).toBe(true);
    expect(screen.getByRole("link", { name: "Simulador" }).getAttribute("href")).toBe(
      "/sdr",
    );
    expect(screen.getByRole("link", { name: "Perfil" }).getAttribute("href")).toBe(
      "/perfil",
    );
    expect(screen.queryByRole("link", { name: "Validação" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Performance" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(screen.getByRole("button", { name: "Sair" })).toBeTruthy();
  });

  it("provides a collapsible sidebar without removing route access or the current page", () => {
    usePathname.mockReturnValue("/dashboard/configuracao");
    render(<TooltipProvider><AppShell><main>Conteúdo privado</main></AppShell></TooltipProvider>);
    const sidebar = screen.getByRole("complementary", { name: "Menu principal" });
    const toggle = screen.getByRole("button", { name: "Alternar navegação" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const current = within(sidebar).getAllByRole("link").find((link) => link.getAttribute("href") === "/dashboard/configuracao")!;
    expect(current.getAttribute("aria-current")).toBe("page");
    expect(within(sidebar).getByRole("link", { name: "Performance" }).hasAttribute("aria-current")).toBe(false);
    expect(screen.getByRole("main").textContent).toBe("Conteúdo privado");
    act(() => current.focus());
    fireEvent.keyDown(current, { key: "b", ctrlKey: true });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(current);
  });
});
