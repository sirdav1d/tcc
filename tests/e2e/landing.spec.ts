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
});

async function hasHorizontalOverflow(page: import("@playwright/test").Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
}
