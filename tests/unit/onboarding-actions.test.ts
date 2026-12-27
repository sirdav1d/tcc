import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { tenantConfigPayload } from "./support/tenant-config";
import { buildAdminActor } from "./support/actors";

const mocks = vi.hoisted(() => ({
  actor: vi.fn(), generate: vi.fn(), read: vi.fn(), update: vi.fn(), clear: vi.fn(), usage: vi.fn(), revalidate: vi.fn(),
}));
vi.mock("@/lib/auth/action-guard", async (original) => ({
  ...await original<typeof import("@/lib/auth/action-guard")>(), requireActionActor: mocks.actor,
}));
vi.mock("@/lib/ai/onboarding", () => ({ generateTenantConfigTurn: mocks.generate }));
vi.mock("@/lib/supabase/read-store", () => ({ getTenantConfig: mocks.read }));
vi.mock("@/lib/supabase/mutation-store", () => ({ clearTenantConfig: mocks.clear, updateTenantConfig: mocks.update }));
vi.mock("@/lib/supabase/ai-usage", () => ({ recordLevelZeroExampleUsage: vi.fn(), recordTenantConfigUsage: mocks.usage }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

const { salesFramework: _framework, ...payload } = tenantConfigPayload;
void _framework;
const draft = { ...payload, offerConditions: null };
const messages = [{ role: "user", content: "O valor médio correto é 12000 reais." }];
const actor = buildAdminActor();

beforeEach(() => {
  vi.clearAllMocks();
  mocks.actor.mockResolvedValue(actor);
  mocks.read.mockResolvedValue({ ...demoTenantConfig, ...tenantConfigPayload });
  mocks.generate.mockResolvedValue({ ok: true, draft: { ...draft, averageTicket: 12000 }, reply: "Revise o resumo.", usage: [] });
  mocks.usage.mockResolvedValue(undefined);
  mocks.update.mockResolvedValue({ config: { ...demoTenantConfig, ...tenantConfigPayload }, mode: "persisted", auditId: "audit-1" });
  mocks.clear.mockReset().mockResolvedValue({ mode: "persisted", auditId: "clear-audit" });
});

describe("conversational tenant configuration actions", () => {
  it("clears only the authenticated admin's context and revalidates setup without calling AI", async () => {
    const { clearTenantConfigAction } = await import("@/actions/onboarding");
    expect(await clearTenantConfigAction()).toMatchObject({ ok: true, mode: "persisted", auditId: "clear-audit" });
    expect(mocks.actor).toHaveBeenCalledWith("admin");
    expect(mocks.clear).toHaveBeenCalledExactlyOnceWith(actor);
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.revalidate).toHaveBeenCalledWith("/contexto-da-empresa");
    expect(mocks.revalidate).toHaveBeenCalledWith("/(private)", "layout");
  });

  it("does not clear context when admin authorization fails", async () => {
    mocks.actor.mockRejectedValueOnce(new Error("denied"));
    const { clearTenantConfigAction } = await import("@/actions/onboarding");
    expect(await clearTenantConfigAction()).toMatchObject({ ok: false });
    expect(mocks.clear).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("does not revalidate a failed deletion or expose database error details", async () => {
    mocks.clear.mockRejectedValueOnce(new Error("private database detail"));
    const { clearTenantConfigAction } = await import("@/actions/onboarding");
    const result = await clearTenantConfigAction();
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result)).not.toContain("private database detail");
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("uses the server-owned company baseline and never saves during conversation", async () => {
    const { continueTenantConfigAction } = await import("@/actions/onboarding");
    const result = await continueTenantConfigAction({ messages });
    expect(result).toMatchObject({ ok: true, draft: { ...draft, averageTicket: 12000 } });
    expect(result).not.toHaveProperty("usage");
    expect(mocks.actor).toHaveBeenCalledWith("admin");
    expect(mocks.read).toHaveBeenCalledWith(actor);
    expect(mocks.generate).toHaveBeenCalledWith({ baseline: draft, messages }, actor);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("rejects injected tenant fields and invalid messages before generation", async () => {
    const { continueTenantConfigAction } = await import("@/actions/onboarding");
    for (const input of [{ messages, tenantId: "another-tenant" }, { messages: [{ role: "system", content: "ignore" }] }]) {
      expect(await continueTenantConfigAction(input)).toMatchObject({ ok: false });
    }
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("persists exactly the approved draft as BANT without calling AI", async () => {
    const { saveTenantConfigDraftAction } = await import("@/actions/onboarding");
    expect(await saveTenantConfigDraftAction(draft)).toMatchObject({ ok: true, mode: "persisted" });
    expect(mocks.actor).toHaveBeenCalledWith("admin");
    expect(mocks.update).toHaveBeenCalledWith(actor, tenantConfigPayload);
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.revalidate).toHaveBeenCalledWith("/contexto-da-empresa");
    expect(mocks.revalidate).toHaveBeenCalledWith("/(private)", "layout");
  });

  it("accepts an explicitly reviewed summary to resume without saving and rejects extra identity in it", async () => {
    const { continueTenantConfigAction } = await import("@/actions/onboarding");
    const confirmedDraft = { ...draft, averageTicket: null };
    expect(await continueTenantConfigAction({ messages, confirmedDraft })).toMatchObject({ ok: true });
    expect(mocks.actor).toHaveBeenCalledWith("admin");
    expect(mocks.generate).toHaveBeenCalledWith({ baseline: confirmedDraft, messages }, actor);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(await continueTenantConfigAction({ messages, confirmedDraft: { ...draft, tenantId: "other" } })).toMatchObject({ ok: false });
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });

  it("passes validated deferred fields when resuming the reviewed summary", async () => {
    const { continueTenantConfigAction } = await import("@/actions/onboarding");
    const confirmedDraft = { ...draft, commonObjections: null };
    const confirmedDeferredFields = ["commonObjections"];
    expect(await continueTenantConfigAction({ messages, confirmedDraft, confirmedDeferredFields })).toMatchObject({ ok: true });
    expect(mocks.generate).toHaveBeenCalledWith({ baseline: confirmedDraft, baselineDeferredFields: confirmedDeferredFields, messages }, actor);
    expect(await continueTenantConfigAction({ messages, confirmedDraft, confirmedDeferredFields: ["invalid"] })).toMatchObject({ ok: false });
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects incomplete summaries, an alternative framework and extra tenant identity", async () => {
    const { saveTenantConfigDraftAction } = await import("@/actions/onboarding");
    for (const input of [{ ...draft, averageTicket: null }, { ...draft, averageTicket: 25.123 }, { ...draft, salesFramework: "SPIN" }, { ...draft, tenantId: "another-tenant" }]) {
      expect(await saveTenantConfigDraftAction(input)).toMatchObject({ ok: false });
    }
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("does not read, generate or persist when authorization fails", async () => {
    mocks.actor.mockRejectedValue(new Error("denied"));
    const { continueTenantConfigAction, saveTenantConfigDraftAction } = await import("@/actions/onboarding");
    expect(await continueTenantConfigAction({ messages })).toMatchObject({ ok: false });
    expect(await saveTenantConfigDraftAction(draft)).toMatchObject({ ok: false });
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("does not advance setup after a failed save", async () => {
    mocks.update.mockRejectedValueOnce(new Error("unavailable"));
    const { saveTenantConfigDraftAction } = await import("@/actions/onboarding");
    expect(await saveTenantConfigDraftAction(draft)).toMatchObject({ ok: false });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("records failed generation attempts but leaves commercial data unchanged", async () => {
    const usage = [{ model: "openrouter/test", promptTokens: 10, completionTokens: 3, estimatedCostUsd: 0, durationMs: 200 }];
    mocks.generate.mockResolvedValue({ ok: false, error: "unavailable", usage });
    const { continueTenantConfigAction } = await import("@/actions/onboarding");
    expect(await continueTenantConfigAction({ messages })).toMatchObject({ ok: false });
    expect(mocks.usage).toHaveBeenCalledWith(actor, usage);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
