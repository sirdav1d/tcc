import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Page from "@/app/(public)/auth/password-updated/page";
afterEach(cleanup);
it.each([{ preview: "1" }, { updated: "1" }])("offers sign-in and an update notice for %j", async (params) => {
  render(await Page({ searchParams: Promise.resolve(params) }));
  expect(screen.getByRole("status")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Entrar" }).getAttribute("href")).toBe("/auth");
});
it.each([{}, { preview: "0" }, { preview: ["1"] }, { updated: ["1"] }])("does not assert a mutation without an explicit marker %j", async (params) => {
  render(await Page({ searchParams: Promise.resolve(params) }));
  expect(screen.getByRole("link", { name: /Solicitar novo link/ })).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
});
it("is unavailable when parameters are omitted", async () => {
  render(await Page({})); expect(screen.getByRole("link", { name: /Solicitar novo link/ })).toBeTruthy();
});
