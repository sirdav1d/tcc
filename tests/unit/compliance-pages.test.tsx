import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SiteLayout from "@/app/(public)/(site)/layout";
import TermsPage from "@/app/(public)/(site)/termos-de-uso/page";
import PrivacyPage from "@/app/(public)/(site)/politica-de-privacidade/page";
import CookiesPage from "@/app/(public)/(site)/politica-de-cookies/page";
import SecurityPage from "@/app/(public)/(site)/seguranca/page";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("public compliance documents", () => {
  it.each([TermsPage, PrivacyPage, CookiesPage, SecurityPage])("renders an accessible document within the shared public experience", (Page) => {
    render(<SiteLayout><Page /></SiteLayout>);
    const main = screen.getByRole("main");
    const article = within(main).getByRole("article");
    expect(within(article).getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const index = within(article).getByRole("navigation");
    for (const link of within(index).getAllByRole("link")) {
      const target = document.getElementById(link.getAttribute("href")!.slice(1));
      expect(target).not.toBeNull();
      expect(article.contains(target)).toBe(true);
      expect(target!.getAttribute("aria-labelledby")).toBeTruthy();
    }
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(screen.getAllByRole("contentinfo")).toHaveLength(1);
    expect(within(main).getAllByRole("button").length).toBeGreaterThan(0);
    expect(within(article).getByRole("link", { name: "ddavid.diniz@gmail.com" }).getAttribute("href")).toBe("mailto:ddavid.diniz@gmail.com");
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getAllByRole("link").some(link => link.getAttribute("href") === "#topo")).toBe(true);
    for (const path of ["/termos-de-uso", "/politica-de-privacidade", "/politica-de-cookies", "/seguranca"]) {
      expect(within(footer).getAllByRole("link").some(link => link.getAttribute("href") === path)).toBe(true);
    }
  });
});
