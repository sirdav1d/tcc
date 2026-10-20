import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Page from "@/app/(public)/auth/reset-password/page";
vi.mock("@/lib/auth/current-user", () => ({ getCurrentActor: () => { throw new Error("No session lookup in preview"); } }));
afterEach(cleanup);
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
