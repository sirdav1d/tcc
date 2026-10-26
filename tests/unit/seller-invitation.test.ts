import { beforeEach, expect, it, vi } from "vitest";
import { setInvitationPasswordAction } from "@/actions/seller-invitation";
import { demoTenant, demoUsers } from "@/constants/demo";

const mocks = vi.hoisted(() => ({ actor: vi.fn(), getUser: vi.fn(), update: vi.fn(), finish: vi.fn(), redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }) }));
vi.mock("@/lib/auth/action-guard", async (original) => ({ ...await original<typeof import("@/lib/auth/action-guard")>(), requireActionActor: mocks.actor }));
vi.mock("@/lib/supabase/clients", () => ({ createServerSupabaseClient: async () => ({ auth: { getUser: mocks.getUser, updateUser: mocks.update } }), hasSupabasePublicEnv: () => true }));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ auth: { admin: { updateUserById: mocks.finish } } }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const form = () => { const data = new FormData(); data.set("password", "New-password-123"); data.set("confirmPassword", "New-password-123"); return data; };
beforeEach(() => { vi.clearAllMocks(); mocks.actor.mockResolvedValue({ user: { ...demoUsers[0], role: "sdr", id: "invited-id" }, tenant: demoTenant, demoMode: false, supabaseUserId: "invited-id" }); mocks.getUser.mockResolvedValue({ data: { user: { id: "invited-id", invited_at: "2026-10-23", app_metadata: { cernify_invitation_pending: true } } }, error: null }); mocks.update.mockResolvedValue({ error: null }); mocks.finish.mockResolvedValue({ error: null }); });
it("refuses a regular account on the invitation password endpoint", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "invited-id", app_metadata: {} } }, error: null });
  expect(await setInvitationPasswordAction({}, form())).toHaveProperty("error");
  expect(mocks.update).not.toHaveBeenCalled();
});
it("sets the password only for the verified pending invitation, then consumes it", async () => {
  await expect(setInvitationPasswordAction({}, form())).rejects.toThrow("redirect:/simulador");
  expect(mocks.update).toHaveBeenCalledWith({ password: "New-password-123" });
  expect(mocks.finish).toHaveBeenCalledWith("invited-id", { app_metadata: { cernify_invitation_pending: false } });
});
