import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { WARMUPS } from "@/constants/warmups";
import { buildLevelTwoMaterialView } from "@/helpers/game/level-two-material";
import { buildAdminActor } from "./support/actors";
import { companyMaterial } from "./support/level-two-material";

const mocks = vi.hoisted(() => ({
  actor: vi.fn(), read: vi.fn(), readMaterial: vi.fn(), saveMaterial: vi.fn(), generate: vi.fn(),
}));
vi.mock("@/lib/auth/action-guard", async (original) => ({ ...await original<typeof import("@/lib/auth/action-guard")>(), requireActionActor: mocks.actor }));
vi.mock("@/lib/supabase/read-store", () => ({ getTenantConfig: mocks.read }));
vi.mock("@/lib/supabase/level-two-material-store", () => ({ readLevelTwoMaterial: mocks.readMaterial, saveLevelTwoMaterial: mocks.saveMaterial }));
vi.mock("@/lib/ai/level-two-material", () => ({ generateLevelTwoMaterial: mocks.generate }));

const config = { ...demoTenantConfig, updatedAt: "2026-12-20T10:00:00.000Z" };
const genericQuestions = WARMUPS[2];
const companyQuestions = buildLevelTwoMaterialView(companyMaterial).questions;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.actor.mockResolvedValue({ ...buildAdminActor(), demoMode: false });
  mocks.read.mockResolvedValue(config);
  mocks.readMaterial.mockResolvedValue(null);
  mocks.generate.mockResolvedValue({ ok: true, content: companyMaterial });
  mocks.saveMaterial.mockResolvedValue(undefined);
});

describe("loadLevelTwoMaterialAction", () => {
  it("resolves the company through the authenticated sdr actor", async () => {
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    await loadLevelTwoMaterialAction();
    expect(mocks.actor).toHaveBeenCalledWith("sdr");
    expect(mocks.read).toHaveBeenCalledWith(expect.objectContaining({ tenant: buildAdminActor().tenant }));
    expect(mocks.readMaterial).toHaveBeenCalledWith(buildAdminActor().tenant.id, 2);
  });

  it("generates the first material of a company and stores it under the context version", async () => {
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    const view = await loadLevelTwoMaterialAction();
    expect(view).toMatchObject({ source: "company", questions: companyQuestions });
    expect(mocks.generate).toHaveBeenCalledWith(config, expect.objectContaining({ demoMode: false }));
    expect(mocks.saveMaterial).toHaveBeenCalledWith({ tenantId: buildAdminActor().tenant.id, levelId: 2, configVersion: config.updatedAt, content: companyMaterial });
  });

  it("reuses the stored material while the company context has the same version", async () => {
    mocks.readMaterial.mockResolvedValue({ configVersion: config.updatedAt, content: companyMaterial });
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    expect(await loadLevelTwoMaterialAction()).toMatchObject({ source: "company", questions: companyQuestions });
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.saveMaterial).not.toHaveBeenCalled();
  });

  it("generates again when the company context changed after the material was stored", async () => {
    mocks.readMaterial.mockResolvedValue({ configVersion: "2026-12-01T10:00:00.000Z", content: companyMaterial });
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    await loadLevelTwoMaterialAction();
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.saveMaterial).toHaveBeenCalledWith(expect.objectContaining({ configVersion: config.updatedAt }));
  });

  it("regenerates a stored material that no longer matches the material contract", async () => {
    mocks.readMaterial.mockResolvedValue({ configVersion: config.updatedAt, content: { ...companyMaterial, example: { opening: "Texto do briefing antigo." } } });
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    expect(await loadLevelTwoMaterialAction()).toMatchObject({ source: "company" });
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });

  it("shows the generic examples and stores nothing when generation fails, so the next visit tries again", async () => {
    mocks.generate.mockResolvedValue({ ok: false });
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    const view = await loadLevelTwoMaterialAction();
    expect(view.source).toBe("generic");
    expect(view.questions).toEqual(genericQuestions);
    expect(mocks.saveMaterial).not.toHaveBeenCalled();
  });

  it("shows the generic examples when the provider usage cannot be confirmed", async () => {
    const { AiUsageError } = await import("@/lib/ai/usage-error");
    mocks.generate.mockRejectedValue(new AiUsageError("ai-limit-reached"));
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    expect(await loadLevelTwoMaterialAction()).toMatchObject({ source: "generic" });
    expect(mocks.saveMaterial).not.toHaveBeenCalled();
  });

  it("keeps the generated material when only the storage fails", async () => {
    mocks.saveMaterial.mockRejectedValue(new Error("database private details"));
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    const view = await loadLevelTwoMaterialAction();
    expect(view).toMatchObject({ source: "company", questions: companyQuestions });
    expect(JSON.stringify(view)).not.toContain("database private details");
  });

  it("does not read or generate for demo context", async () => {
    mocks.actor.mockResolvedValue({ ...buildAdminActor(), demoMode: true });
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    expect(await loadLevelTwoMaterialAction()).toMatchObject({ source: "generic" });
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("does not answer for unauthenticated requests", async () => {
    mocks.actor.mockRejectedValue(new Error("no session"));
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    await expect(loadLevelTwoMaterialAction()).rejects.toThrow("no session");
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("hides configuration read failures behind the generic examples", async () => {
    mocks.read.mockRejectedValue(new Error("database private details"));
    const { loadLevelTwoMaterialAction } = await import("@/actions/level-two-material");
    const view = await loadLevelTwoMaterialAction();
    expect(view.source).toBe("generic");
    expect(JSON.stringify(view)).not.toContain("database private details");
    expect(mocks.generate).not.toHaveBeenCalled();
  });
});
