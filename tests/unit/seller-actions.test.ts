import { beforeEach, expect, it, vi } from "vitest";
import { createSellerAction, removeSellerAction, updateSellerAction } from "@/actions/sellers";
import { AuthorizationError } from "@/lib/auth/current-user";
import { demoTenant, demoUsers } from "@/constants/demo";

const mocks = vi.hoisted(() => ({ actor: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/auth/action-guard", async (original) => ({ ...await original<typeof import("@/lib/auth/action-guard")>(), requireActionActor: mocks.actor }));
vi.mock("@/lib/supabase/sellers-mutation-store", async (original) => ({ ...await original<typeof import("@/lib/supabase/sellers-mutation-store")>(), createCompanySeller: mocks.create, updateCompanySeller: mocks.update, removeCompanySeller: mocks.remove }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
const actor = { user: demoUsers[0], tenant: demoTenant, demoMode: false, supabaseUserId: "admin" };
const id = "00000000-0000-4000-8000-000000000001";
const input = { fullName: "Mariana Souza", email: "mariana@example.test" };

beforeEach(() => { vi.clearAllMocks(); mocks.actor.mockResolvedValue(actor); mocks.create.mockResolvedValue({ id, name: input.fullName, email: input.email }); mocks.update.mockResolvedValue({ seller: { id, name: input.fullName, email: input.email }, emailConfirmationPending: false }); });

it("requires an admin and takes the company from the verified actor", async () => {
  expect(await createSellerAction(input)).toMatchObject({ ok: true, mode: "persisted", seller: { id } });
  expect(mocks.actor).toHaveBeenCalledWith("admin");
  expect(mocks.create).toHaveBeenCalledWith(actor, input);
  expect((await createSellerAction({ ...input, tenantId: "foreign", role: "admin" })).ok).toBe(false);
  expect(mocks.create).toHaveBeenCalledTimes(1);
  expect(mocks.revalidate).toHaveBeenCalledWith("/(private)", "layout");
});
it("does not mutate when authorization fails", async () => {
  mocks.actor.mockRejectedValue(new AuthorizationError());
  expect((await removeSellerAction({ id })).ok).toBe(false);
  expect(mocks.remove).not.toHaveBeenCalled();
});
it("rejects email changes and updates only the seller name", async () => {
  expect((await updateSellerAction({ ...input, id })).ok).toBe(false);
  expect(mocks.update).not.toHaveBeenCalled();
  expect((await updateSellerAction({ fullName: input.fullName, id })).ok).toBe(true);
  expect(mocks.update).toHaveBeenCalledWith(actor, { fullName: input.fullName, id });
});
it("only reports removal after confirmed persistence", async () => {
  mocks.remove.mockRejectedValueOnce(new Error("database unavailable"));
  expect((await removeSellerAction({ id })).ok).toBe(false);
  expect(mocks.revalidate).not.toHaveBeenCalled();
  mocks.remove.mockResolvedValueOnce(undefined);
  expect(await removeSellerAction({ id })).toMatchObject({ ok: true, mode: "persisted" });
  expect(mocks.remove).toHaveBeenLastCalledWith(actor, id);
  expect(mocks.revalidate).toHaveBeenCalledWith("/(private)", "layout");
});
it("keeps demo mutations local without sending an invitation", async () => {
  mocks.actor.mockResolvedValue({ ...actor, demoMode: true });
  expect(await createSellerAction(input)).toMatchObject({ ok: true, mode: "demo" });
  expect(await updateSellerAction({ fullName: input.fullName, id })).toMatchObject({ ok: true, mode: "demo" });
  expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled();
});
