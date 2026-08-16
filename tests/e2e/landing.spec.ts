import { expect, test } from "@playwright/test";

test.describe("public landing", () => {
  test("exposes the product story without raster landing imagery", async ({ page }) => {
    await page.goto("/");
    const title = await page.title();
    expect(title.trim()).not.toBe("");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", title);
    await expect(page.locator('meta[name="description"]')).not.toHaveAttribute("content", "");
    await expect(page.locator("main img")).toHaveCount(0);
    await expect(page.locator("#como-funciona")).toHaveCount(1);
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test("keeps free account creation available", async ({ page }) => {
    await page.goto("/");
    const accountLink = page.locator('main a[href="/auth"]').first();
    await expect(accountLink).toBeVisible();
    await accountLink.click();
    await expect(page).toHaveURL(/\/auth$/);
  });

  test("keeps every public anchor usable after scrolling", async ({ page }, testInfo) => {
    await page.goto("/");
    const mobile = testInfo.project.name.includes("mobile");
    if (mobile) {
      await page.getByRole("button", { name: "Abrir navegação" }).click();
    }

    const navigation = mobile
      ? page.getByRole("dialog").getByRole("navigation", { name: "Navegação móvel" })
      : page.getByRole("navigation", { name: "Navegação principal" });
    const links = navigation.locator('a[href^="/#"]');
    await expect(links).toHaveCount(3);
    expect(await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")))).toEqual([
      "/#como-funciona",
      "/#simulacao",
      "/#trilha",
    ]);

    await links.first().click();
    await expect(page).toHaveURL(/#como-funciona$/);
    await expect(page.locator("#como-funciona")).toBeInViewport();
    if (mobile) await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.locator("#como-funciona").scrollIntoViewIfNeeded();
    await expect(page.locator("header")).toBeInViewport();
  });

  test("renders one distinct product asset for every level", async ({ page }) => {
    await page.goto("/#trilha");
    const panels = page.locator("#trilha [data-level-panel]");
    await expect(panels).toHaveCount(6);
    const visualKeys = await panels.evaluateAll((nodes) =>
      nodes.map((node) =>
        node.querySelector("[data-level-visual]")?.getAttribute("data-level-visual"),
      ),
    );
    expect(new Set(visualKeys)).toHaveProperty("size", 6);
  });

  test("connects every public anchor to an existing section", async ({ page }) => {
    await page.goto("/");
    const hrefs = await page
      .locator('header nav[aria-label="Navegação principal"] a[href^="/#"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    expect(hrefs).toHaveLength(3);
    for (const href of hrefs) {
      expect(href).toBeTruthy();
      await expect(page.locator(href!.replace("/", ""))).toHaveCount(1);
    }
  });

  test("stabilizes the conversation when reduced motion is requested", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/#simulacao");
    const demo = page.locator('[data-testid="live-conversation-demo"]');
    await expect(demo).toHaveAttribute("data-stage", "5");
    const stage = await demo.getAttribute("data-stage");
    await page.waitForTimeout(1800);
    expect(await demo.getAttribute("data-stage")).toBe(stage);
  });

  test("keeps waitlist validation and provider failure accessible", async ({ page }) => {
    await page.goto("/#lista-de-espera");
    const input = page.locator('input[name="email"][type="email"]');
    const honeypot = page.locator('input[name="companyWebsite"]');
    const feedback = page.locator("#waitlist-feedback");
    await expect(honeypot).toHaveCount(1);
    await expect(honeypot).toBeHidden();
    const id = await input.getAttribute("id");
    expect(id).toBeTruthy();
    await expect(page.locator(`label[for="${id}"]`)).toHaveCount(1);

    await input.fill("invalid");
    await page.locator('form button[type="submit"]').click();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("invalid");
    await expect(feedback).toHaveAttribute("data-status", "invalid");

    await input.fill("person@example.com");
    await page.locator('form button[type="submit"]').click();
    await expect(input).not.toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveValue("person@example.com");
    await expect(feedback).toHaveAttribute("data-status", "error");
    await expect(page.locator('form button[type="submit"]')).toBeEnabled();
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test("uses only real footer destinations", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
    const hrefs = await page.locator("footer a").evaluateAll((links) =>
      links.map((link) => link.getAttribute("href")),
    );
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/#como-funciona",
        "/#simulacao",
        "/#trilha",
        "/auth",
        "/dashboard",
      ]),
    );
    expect(hrefs.every((href) => href && href !== "#")).toBe(true);
    for (const href of hrefs.filter((value): value is string => Boolean(value?.startsWith("/#")))) {
      await expect(page.locator(href.replace("/", ""))).toHaveCount(1);
    }
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});

async function hasHorizontalOverflow(page: import("@playwright/test").Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
}
