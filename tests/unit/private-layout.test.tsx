import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PrivateLayout from "@/app/(private)/layout";
import { buildAdminActor, buildSdrActor } from "./support/actors";

const { requirePrivateSession, setup, managerShell } = vi.hoisted(() => ({ requirePrivateSession: vi.fn(), setup: vi.fn(), managerShell: vi.fn() }));

vi.mock("@/lib/auth/page-guard", () => ({ requirePrivateSession }));
vi.mock("@/lib/supabase/manager-setup-store", () => ({ getManagerSetupForActor: setup }));
vi.mock("@/components/layout/manager-shell", () => ({
  ManagerShell: (props: { children: React.ReactNode; userName: string }) => { managerShell(props); return <section aria-label="Gestor"><span>{props.userName}</span>{props.children}</section>; },
}));
vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <section aria-label="Vendedor">{children}</section>,
}));

beforeEach(() => { vi.clearAllMocks(); setup.mockResolvedValue({ contextConfigured: true, sellersRegistered: false }); });

describe("private layout", () => {
  it("wraps admin pages in the shared manager shell with the authenticated name", async () => {
    const actor = buildAdminActor();
    requirePrivateSession.mockResolvedValue(actor);
    render(await PrivateLayout({ children: <main /> }));
    expect(screen.getByRole("region", { name: "Gestor" }).contains(screen.getByRole("main"))).toBe(true);
    expect(screen.getByText(actor.user.fullName)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Vendedor" })).toBeNull();
    expect(requirePrivateSession).toHaveBeenCalledOnce();
    expect(setup).toHaveBeenCalledWith(actor);
    expect(managerShell).toHaveBeenCalledWith(expect.objectContaining({ setup: { contextConfigured: true, sellersRegistered: false } }));
  });

  it("wraps SDR pages in the shared SDR shell", async () => {
    requirePrivateSession.mockResolvedValue(buildSdrActor());
    render(await PrivateLayout({ children: <main /> }));
    expect(screen.getByRole("region", { name: "Vendedor" }).contains(screen.getByRole("main"))).toBe(true);
    expect(screen.queryByRole("region", { name: "Gestor" })).toBeNull();
    expect(setup).not.toHaveBeenCalled();
  });

  it("waits for authentication before rendering private navigation or content", async () => {
    const redirect = new Error("Authentication required");
    requirePrivateSession.mockRejectedValueOnce(redirect);
    await expect(PrivateLayout({ children: <main /> })).rejects.toBe(redirect);
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByRole("main")).toBeNull();
    expect(setup).not.toHaveBeenCalled();
  });
});
