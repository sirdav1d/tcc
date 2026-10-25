import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SimulatorPage from "@/app/(private)/simulador/page";
import { requirePageActor, requirePrivateSession } from "@/lib/auth/page-guard";
import { demoUsers } from "@/constants/demo";

vi.mock("@/lib/supabase/clients", () => ({
  hasSupabasePublicEnv: () => false,
  isLocalSupabaseDemoAllowed: () => true,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

describe("demo identity across the private layout and simulator", () => {
  it("uses the layout manager identity when authorizing the simulator route", async () => {
    const layoutActor = await requirePrivateSession();
    const pageActor = await requirePageActor("sdr", "/simulador");
    expect(layoutActor.user.id).toBe(demoUsers[0].id);
    expect(pageActor.user.id).toBe(layoutActor.user.id);
    expect(pageActor.user.role).toBe(layoutActor.user.role);
  });

  it("opens the manager foundations page through the actual simulator page and guards", async () => {
    render(await SimulatorPage());
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: Fundamentos" }));
    expect(await screen.findByRole("tab", { name: "Papel do SDR" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
