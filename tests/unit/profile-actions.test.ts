import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSdrActor } from "./support/actors";

const actor = buildSdrActor();
const features = vi.hoisted(() => ({ personalAi: true }));
vi.mock("@/constants/ai-usage", async (original) => ({ ...await original<typeof import("@/constants/ai-usage")>(), get PERSONAL_AI_PROVIDER_ENABLED() { return features.personalAi; } }));
beforeEach(() => { features.personalAi = true; });

describe("profile actions", () => {
  afterEach(() => {
    for (const modulePath of [
      "@/lib/auth/action-guard",
      "@/lib/supabase/clients",
      "@/lib/supabase/ai-usage-report",
      "next/cache",
    ]) vi.doUnmock(modulePath);
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("saves only a whitelisted avatar in the authenticated user metadata", async () => {
    const mocks = mockProfileActions();
    const { updateProfileAvatarAction } = await import("@/actions/profile");
    expect((await updateProfileAvatarAction({ avatarId: "ana-martins" })).ok).toBe(true);
    expect(mocks.updateUser).toHaveBeenCalledWith({ data: { avatar_id: "ana-martins" } });
    // The session is reissued so the new avatar reaches the JWT that pages read through getClaims.
    expect(mocks.refreshSession).toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("rejects external avatar URLs and client-supplied identities", async () => {
    const mocks = mockProfileActions();
    const { updateProfileAvatarAction } = await import("@/actions/profile");
    expect((await updateProfileAvatarAction({ avatarId: "https://external.test/photo.png" })).ok).toBe(false);
    expect((await updateProfileAvatarAction({ avatarId: "ana-martins", userId: "other" })).ok).toBe(false);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("prevents personal token-limit changes while user-provided providers are unavailable", async () => {
    features.personalAi = false;
    const mocks = mockProfileActions();
    const { updateProfileTokenLimitAction } = await import("@/actions/profile");
    expect((await updateProfileTokenLimitAction({ monthlyTokenLimit: 100 })).ok).toBe(false);
    expect(mocks.updatePersonalAiTokenLimit).not.toHaveBeenCalled();
  });

  it("rejects client-supplied identity before updating the profile", async () => {
    const mocks = mockProfileActions();
    const { updateProfileNameAction } = await import("@/actions/profile");

    const result = await updateProfileNameAction({ fullName: "Novo nome", userId: "other-user" });

    expect(result).toMatchObject({ ok: false, issues: expect.any(Object) });
    expect(mocks.requireActionActor).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("updates only the authenticated actor row and confirms it was returned", async () => {
    const mocks = mockProfileActions();
    const { updateProfileNameAction } = await import("@/actions/profile");

    await expect(updateProfileNameAction({ fullName: "  Novo nome  " })).resolves.toEqual({ ok: true });

    expect(mocks.requireActionActor).toHaveBeenCalledWith("sdr");
    expect(mocks.update).toHaveBeenCalledWith({ full_name: "Novo nome" });
    expect(mocks.eq).toHaveBeenNthCalledWith(1, "id", actor.user.id);
    expect(mocks.eq).toHaveBeenNthCalledWith(2, "tenant_id", actor.tenant.id);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/perfil");
  });

  it("does not report success when the scoped profile row was not updated", async () => {
    const mocks = mockProfileActions({ updatedRow: null });
    const { updateProfileNameAction } = await import("@/actions/profile");

    const result = await updateProfileNameAction({ fullName: "Novo nome" });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects an unauthenticated mutation before creating a Supabase client", async () => {
    const mocks = mockProfileActions({ actorError: new Error("authentication required") });
    const { updateProfileNameAction } = await import("@/actions/profile");

    const result = await updateProfileNameAction({ fullName: "Novo nome" });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects a mismatched password confirmation before calling Supabase Auth", async () => {
    const mocks = mockProfileActions();
    const { updateProfilePasswordAction } = await import("@/actions/profile");

    const result = await updateProfilePasswordAction({
      currentPassword: "old-password",
      password: "new-password",
      confirmation: "different-password",
    });

    expect(result).toMatchObject({ ok: false, issues: expect.any(Object) });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("changes a password only after verifying the current password", async () => {
    const mocks = mockProfileActions();
    const { updateProfilePasswordAction } = await import("@/actions/profile");

    await expect(updateProfilePasswordAction({
      currentPassword: "old-password",
      password: "new-password",
      confirmation: "new-password",
    })).resolves.toEqual({ ok: true });

    expect(mocks.updateUser).toHaveBeenCalledWith({
      password: "new-password",
      current_password: "old-password",
    });
  });

  it("returns a login recovery path when the provider requires reauthentication", async () => {
    const mocks = mockProfileActions({ authError: { code: "reauthentication_needed" } });
    const { updateProfilePasswordAction } = await import("@/actions/profile");

    const result = await updateProfilePasswordAction({
      currentPassword: "old-password",
      password: "new-password",
      confirmation: "new-password",
    });

    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("/auth?next=/perfil") });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([undefined, -1, 1.5, 2_147_483_648])(
    "rejects invalid personal token limits before persistence: %s",
    async (monthlyTokenLimit) => {
      const mocks = mockProfileActions();
      const { updateProfileTokenLimitAction } = await import("@/actions/profile");

      const result = await updateProfileTokenLimitAction({ monthlyTokenLimit });

      expect(result).toMatchObject({ ok: false, issues: expect.any(Object) });
      expect(mocks.updatePersonalAiTokenLimit).not.toHaveBeenCalled();
    }
  );

  it.each([null, 0, 2_147_483_647])("updates a valid personal token limit without resetting usage: %s", async (monthlyTokenLimit) => {
    const mocks = mockProfileActions();
    const { updateProfileTokenLimitAction } = await import("@/actions/profile");

    await expect(updateProfileTokenLimitAction({ monthlyTokenLimit })).resolves.toEqual({ ok: true });

    expect(mocks.updatePersonalAiTokenLimit).toHaveBeenCalledWith(actor, monthlyTokenLimit);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/perfil");
  });

  it("keeps all profile changes non-persistent in explicit demo mode", async () => {
    const mocks = mockProfileActions({ actor: buildSdrActor({ demoMode: true, supabaseUserId: null }) });
    const { updateProfileNameAction, updateProfilePasswordAction, updateProfileTokenLimitAction } = await import("@/actions/profile");

    await expect(updateProfileNameAction({ fullName: "Novo nome" })).resolves.toEqual({ ok: true });
    await expect(updateProfilePasswordAction({
      currentPassword: "old-password",
      password: "new-password",
      confirmation: "new-password",
    })).resolves.toEqual({ ok: true });
    await expect(updateProfileTokenLimitAction({ monthlyTokenLimit: 100 })).resolves.toEqual({ ok: true });

    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
    expect(mocks.updatePersonalAiTokenLimit).not.toHaveBeenCalled();
  });
});

function mockProfileActions(input: {
  actor?: typeof actor;
  actorError?: Error;
  updatedRow?: { id: string } | null;
  authError?: { code: string } | null;
} = {}) {
  const requireActionActor = input.actorError
    ? vi.fn().mockRejectedValue(input.actorError)
    : vi.fn().mockResolvedValue(input.actor ?? actor);
  const revalidatePath = vi.fn();
  const updatePersonalAiTokenLimit = vi.fn().mockResolvedValue(undefined);
  const updateUser = vi.fn().mockResolvedValue({ data: { user: {} }, error: input.authError ?? null });
  const refreshSession = vi.fn().mockResolvedValue({ data: {}, error: null });
  const maybeSingle = vi.fn().mockResolvedValue({ data: input.updatedRow === undefined ? { id: actor.user.id } : input.updatedRow, error: null });
  const select = vi.fn(() => ({ maybeSingle }));
  const eq = vi.fn();
  eq.mockReturnValueOnce({ eq }).mockReturnValueOnce({ select });
  const update = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ update }));
  const createServerSupabaseClient = vi.fn().mockResolvedValue({ auth: { updateUser, refreshSession }, from });

  vi.doMock("@/lib/auth/action-guard", () => ({
    requireActionActor,
    actionValidationError: (error: { flatten: () => object }) => ({ ok: false, error: "Dados inválidos.", issues: error.flatten() }),
    actionErrorResult: (_error: unknown, fallback: string) => ({ ok: false, error: fallback }),
  }));
  vi.doMock("@/lib/supabase/clients", () => ({
    createServerSupabaseClient,
  }));
  vi.doMock("@/lib/supabase/ai-usage-report", () => ({ updatePersonalAiTokenLimit }));
  vi.doMock("next/cache", () => ({ revalidatePath }));

  return { requireActionActor, revalidatePath, updatePersonalAiTokenLimit, updateUser, refreshSession, update, eq, createServerSupabaseClient };
}
