import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { LandingPage } from "@/components/landing/landing-page";
import { PublicHeader } from "@/components/layout/public-header";

afterEach(() => { document.body.innerHTML = ""; });

describe("landing navigation contracts", () => {
  it("resolves every in-page navigation link to an existing unique section", () => {
    document.body.innerHTML = renderToStaticMarkup(createElement("div", null, createElement(PublicHeader), createElement(LandingPage)));
    const ids = Array.from(document.querySelectorAll("[id]"), (node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href^="/#"]')) {
      expect(document.getElementById(link.getAttribute("href")!.slice(2))).not.toBeNull();
    }
    for (const control of document.querySelectorAll("[aria-controls]")) {
      expect(document.getElementById(control.getAttribute("aria-controls")!)).not.toBeNull();
    }
    expect(document.querySelectorAll("main h1")).toHaveLength(1);
  });
});
