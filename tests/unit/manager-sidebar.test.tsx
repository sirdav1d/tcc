import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ManagerShell } from "@/components/layout/manager-shell";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("next/navigation", () => ({ usePathname: () => "/perfil" }));
const signOut = vi.hoisted(() => vi.fn());
vi.mock("@/actions/auth", () => ({ signOutAction: signOut }));
beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => vi.unstubAllGlobals());

it("identifies logout with a tooltip only while collapsed without submitting the form", async () => {
  render(<TooltipProvider><ManagerShell userName="Pessoa" setup={{ contextConfigured: true, sellersRegistered: false }}><main /></ManagerShell></TooltipProvider>);
  const exit = screen.getByRole("button", { name: "Sair" });
  fireEvent.focus(exit);
  expect(screen.queryByRole("tooltip", { name: "Sair" })).toBeNull();
  fireEvent.blur(exit);
  fireEvent.click(screen.getByRole("button", { name: "Alternar navegação" }));
  fireEvent.focus(exit);
  expect(await screen.findByRole("tooltip", { name: "Sair" })).toBeTruthy();
  expect(signOut).not.toHaveBeenCalled();
});
