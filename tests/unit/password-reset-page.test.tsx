import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Page from "@/app/(public)/auth/reset-password/page";
const mocks = vi.hoisted(() => ({
  hasSupabasePublicEnv: vi.fn(() => false),
  getPasswordRecoveryUserId: vi.fn(),
  update: vi.fn(async () => ({})),
  preview: vi.fn(async () => ({})),
}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentActor: () => { throw new Error("No session lookup in preview"); } }));
vi.mock("@/lib/supabase/clients", () => ({ hasSupabasePublicEnv: mocks.hasSupabasePublicEnv }));
vi.mock("@/lib/auth/password-recovery", () => ({ getPasswordRecoveryUserId: mocks.getPasswordRecoveryUserId }));
vi.mock("@/actions/password-recovery", () => ({ updateRecoveredPasswordAction: mocks.update, previewPasswordResetAction: mocks.preview }));
afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.hasSupabasePublicEnv.mockReturnValue(false); });
it.each([{}, { preview: "0" }, { preview: ["1"] }, { preview: "1", error: "expired" }, { preview: "1", error: ["expired", "other"] }])("rejects unavailable reset previews %j", async (params) => {
  render(await Page({ searchParams: Promise.resolve(params) }));
  expect(screen.queryByLabelText("Nova senha")).toBeNull();
  expect(screen.getByRole("link", { name: /Solicitar novo link/ }).getAttribute("href")).toBe("/auth?mode=recovery");
});
it("opens two password controls only for explicit preview", async () => {
  render(await Page({ searchParams: Promise.resolve({ preview: "1" }) }));
  expect(screen.getByLabelText("Nova senha")).toBeTruthy(); expect(screen.getByLabelText("Confirmar nova senha")).toBeTruthy();
});
it("defaults to expired without parameters", async () => {
  render(await Page({})); expect(screen.queryByLabelText("Nova senha")).toBeNull();
});
it("submits a recent recovery session to the real password update", async () => {
  mocks.hasSupabasePublicEnv.mockReturnValue(true);
  mocks.getPasswordRecoveryUserId.mockResolvedValue("user-1");
  render(await Page({ searchParams: Promise.resolve({}) }));
  for (const label of ["Nova senha", "Confirmar nova senha"]) fireEvent.change(screen.getByLabelText(label), { target: { value: "new-password" } });
  fireEvent.submit(screen.getByLabelText("Nova senha").closest("form")!);
  await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
  expect(mocks.preview).not.toHaveBeenCalled();
});
it("ignores the preview flag when Supabase is configured without a recovery session", async () => {
  mocks.hasSupabasePublicEnv.mockReturnValue(true);
  mocks.getPasswordRecoveryUserId.mockResolvedValue(null);
  render(await Page({ searchParams: Promise.resolve({ preview: "1" }) }));
  expect(screen.queryByLabelText("Nova senha")).toBeNull();
  expect(screen.getByRole("link", { name: /Solicitar novo link/ })).toBeTruthy();
});
