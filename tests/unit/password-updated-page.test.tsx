import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Page from "@/app/(public)/auth/password-updated/page";
afterEach(cleanup);
it("offers sign-in and a preview notice only for explicit preview", async () => {
  render(await Page({ searchParams: Promise.resolve({ preview: "1" }) }));
  expect(screen.getByRole("status")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Entrar" }).getAttribute("href")).toBe("/auth");
});
it.each([{}, { preview: "0" }, { preview: ["1"] }])("does not assert a mutation without explicit preview %j", async (params) => {
  render(await Page({ searchParams: Promise.resolve(params) }));
  expect(screen.getByRole("link", { name: /Solicitar novo link/ })).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
});
it("is unavailable when parameters are omitted", async () => {
  render(await Page({})); expect(screen.getByRole("link", { name: /Solicitar novo link/ })).toBeTruthy();
});
