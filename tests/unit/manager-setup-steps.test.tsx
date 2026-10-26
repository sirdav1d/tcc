import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ManagerSetupSteps } from "@/components/layout/manager-setup";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

it("links each pending step to its task and identifies the first next action", () => {
  render(<TooltipProvider><SidebarProvider><ManagerSetupSteps setup={{ contextConfigured: false, sellersRegistered: false }} /></SidebarProvider></TooltipProvider>);
  const steps = within(screen.getByRole("navigation", { name: "Primeiros passos" }));
  expect(steps.getByRole("link", { name: "Configurar contexto: pendente" }).getAttribute("href")).toBe("/contexto-da-empresa");
  expect(steps.getByRole("link", { name: "Configurar contexto: pendente" }).getAttribute("aria-current")).toBe("step");
  expect(steps.getByRole("link", { name: "Cadastrar vendedores: pendente" }).getAttribute("href")).toBe("/vendedores");
});

it("advances the accessible next action after context is saved and preserves completion while collapsed", () => {
  const { rerender } = render(<TooltipProvider><SidebarProvider defaultOpen={false}><ManagerSetupSteps setup={{ contextConfigured: true, sellersRegistered: false }} /></SidebarProvider></TooltipProvider>);
  expect(screen.getByRole("link", { name: "Configurar contexto: concluído" }).getAttribute("aria-current")).toBeNull();
  expect(screen.getByRole("link", { name: "Cadastrar vendedores: pendente" }).getAttribute("aria-current")).toBe("step");
  rerender(<TooltipProvider><SidebarProvider defaultOpen={false}><ManagerSetupSteps setup={{ contextConfigured: true, sellersRegistered: true }} /></SidebarProvider></TooltipProvider>);
  expect(screen.getByRole("link", { name: "Cadastrar vendedores: concluído" }).getAttribute("aria-current")).toBeNull();
  expect(screen.queryByRole("link", { name: /pendente/ })).toBeNull();
});
