import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { buildAdminActor } from "./support/actors";
import { logisticsExample } from "./support/level-zero-examples";

const { actor, read, generate, recordUsage } = vi.hoisted(() => ({ actor: vi.fn(), read: vi.fn(), generate: vi.fn(), recordUsage: vi.fn() }));
vi.mock("@/lib/auth/action-guard", async (original) => ({ ...await original<typeof import("@/lib/auth/action-guard")>(), requireActionActor: actor }));
vi.mock("@/lib/supabase/read-store", () => ({ getTenantConfig: read }));
vi.mock("@/lib/ai/level-zero-examples", () => ({ generateLevelZeroExamples: generate }));
vi.mock("@/lib/supabase/ai-usage", () => ({ recordLevelZeroExampleUsage: recordUsage, recordTenantConfigUsage: vi.fn() }));

const usage = [{ model: "groq/test", promptTokens: 120, completionTokens: 80, durationMs: 1000, estimatedCostUsd: 0 }];

beforeEach(() => {
  vi.clearAllMocks();
  actor.mockResolvedValue({ ...buildAdminActor(), demoMode: false });
  read.mockResolvedValue(demoTenantConfig);
  generate.mockResolvedValue({ ok: true, example: logisticsExample, usage });
  recordUsage.mockResolvedValue(undefined);
});

describe("prepareLevelZeroExamplesAction", () => {
  it("resolves context through the authenticated actor rather than client data", async () => {
    const { prepareLevelZeroExamplesAction } = await import("@/actions/onboarding");
    expect(await prepareLevelZeroExamplesAction()).toEqual({ ok: true, example: logisticsExample });
    expect(actor).toHaveBeenCalledWith("sdr");
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ tenant: buildAdminActor().tenant }));
    expect(generate).toHaveBeenCalledWith(demoTenantConfig, expect.objectContaining({ demoMode: false }));
    expect(recordUsage).toHaveBeenCalledWith(expect.objectContaining({ tenant: buildAdminActor().tenant }), usage);
  });

  it("never generates for unauthenticated requests", async () => {
    actor.mockRejectedValue(new Error("no session"));
    const { prepareLevelZeroExamplesAction } = await import("@/actions/onboarding");
    expect(await prepareLevelZeroExamplesAction()).toMatchObject({ ok: false });
    expect(read).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });

  it("does not present demo context as a real company", async () => {
    actor.mockResolvedValue({ ...buildAdminActor(), demoMode: true });
    const { prepareLevelZeroExamplesAction } = await import("@/actions/onboarding");
    expect(await prepareLevelZeroExamplesAction()).toMatchObject({ ok: false, code: "missing-context" });
    expect(read).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });

  it("does not generate from a missing or inaccessible configuration", async () => {
    read.mockRejectedValue(new Error("database private details"));
    const { prepareLevelZeroExamplesAction } = await import("@/actions/onboarding");
    const result = await prepareLevelZeroExamplesAction();
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result)).not.toContain("database private details");
    expect(generate).not.toHaveBeenCalled();
  });

  it("records consumed tokens even when the generated case is rejected", async () => {
    generate.mockResolvedValue({ ok: false, error: "indisponível", code: "unavailable", usage });
    const { prepareLevelZeroExamplesAction } = await import("@/actions/onboarding");
    expect(await prepareLevelZeroExamplesAction()).toMatchObject({ ok: false, code: "unavailable" });
    expect(recordUsage).toHaveBeenCalledWith(expect.anything(), usage);
  });

  it("offers configuration only to admins when the business context is missing", async () => {
    generate.mockResolvedValue({ ok: false, code: "missing-context", error: "incomplete", usage: [] });
    const { prepareLevelZeroExamplesAction } = await import("@/actions/onboarding");
    expect(await prepareLevelZeroExamplesAction()).toMatchObject({ ok: false, canConfigure: true });
    const admin = buildAdminActor();
    actor.mockResolvedValue({ ...admin, user: { ...admin.user, role: "sdr" } });
    expect(await prepareLevelZeroExamplesAction()).toMatchObject({ ok: false, canConfigure: false });
  });
});
