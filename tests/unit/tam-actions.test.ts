import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import { mockActionGuard, resetActionTestModules } from "./support/actions";
import { buildSdrActor } from "./support/actors";

const payload = {
  perceivedUsefulness: 5,
  perceivedEaseOfUse: 4,
  behavioralIntention: 5,
  comments: "O fluxo ajudou a treinar perguntas de descoberta.",
};

describe("submitTamAction", () => {
  afterEach(() => resetActionTestModules(["@/lib/supabase/mutation-store"]));

  it("rejects invalid Likert scales before authenticating or persisting", async () => {
    const mocks = mockTamAction();
    const { submitTamAction } = await import("@/actions/tam");

    const result = await submitTamAction({ ...payload, perceivedUsefulness: 6 });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.requireActionActor).not.toHaveBeenCalled();
    expect(mocks.persistTamResponse).not.toHaveBeenCalled();
  });

  it("persists a valid response for the authenticated SDR only", async () => {
    const mocks = mockTamAction();
    const { submitTamAction } = await import("@/actions/tam");

    const result = await submitTamAction({ ...payload, tenantId: "attacker-tenant" });

    expect(result).toMatchObject({ ok: true, mode: "persisted" });
    expect(mocks.requireActionActor).toHaveBeenCalledWith("sdr");
    expect(mocks.persistTamResponse).toHaveBeenCalledWith(
      expect.objectContaining({ tenant: demoTenant, user: demoUsers[1] }),
      payload
    );
  });
});

function mockTamAction() {
  const requireActionActor = mockActionGuard(buildSdrActor(), "Falha ao salvar TAM.");
  const persistTamResponse = vi.fn().mockResolvedValue({
    mode: "persisted",
    response: { id: "tam-1", tenantId: demoTenant.id, userId: demoUsers[1].id },
  });

  vi.doMock("@/lib/supabase/mutation-store", () => ({ persistTamResponse }));
  vi.doMock("next/cache", () => ({ revalidatePath: vi.fn() }));
  return { requireActionActor, persistTamResponse };
}
