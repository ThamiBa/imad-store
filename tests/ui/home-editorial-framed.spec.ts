import { test, expect } from "@playwright/test";

for (const width of [320, 390, 768, 1440]) {
  test(`Editorial home frames the original merchandise and its action at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?stats_test=1");
    const hero = page.getByRole("region", { name: "مختارات IMAD Mode", exact: true });
    await expect(hero.locator(".hero-editorial-heading")).toHaveText("أناقة لكل يوم");
    await expect(hero.locator(".hero-photo")).toHaveAttribute("src", /sac.webp/);
    const supports = hero.locator(".hero-supporting");
    await expect(supports).toHaveCount(2);
    for (const support of await supports.all()) {
      await expect(support).toHaveAttribute("aria-hidden", "true");
      if (width < 768) await expect(support).toBeHidden();
      else await expect(support).toBeVisible();
    }
    const cards = page.locator(".home-featured-products .catalog-card-framed");
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toHaveCSS("border-top-width", "1px");
    const columns = await cards
      .first()
      .locator("..")
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    expect(columns).toBe(width < 768 ? 2 : 3);
    for (const card of await cards.all()) {
      const geometry = await card.evaluate((el) => {
        const outer = el.getBoundingClientRect();
        return [
          ".catalog-card-image",
          ".card-title-row",
          ".card-price",
          ".product-option-preview",
          ".card-bottom a",
        ].map((selector) => {
          const inner = el.querySelector(selector)!.getBoundingClientRect();
          return (
            inner.left >= outer.left &&
            inner.right <= outer.right + 1 &&
            inner.top >= outer.top &&
            inner.bottom <= outer.bottom + 1
          );
        });
      });
      expect(geometry.every(Boolean)).toBe(true);
      const priceIsCentred = await card.evaluate((el) => {
        const frame = el.getBoundingClientRect();
        const price = el.querySelector(".product-current-price")!.getBoundingClientRect();
        return Math.abs((price.left + price.right) / 2 - (frame.left + frame.right) / 2) < 1;
      });
      expect(priceIsCentred).toBe(true);
      await expect(card.locator(".product-option-preview")).toContainText("الألوان");
      await expect(card.locator(".product-size-preview")).toBeVisible();
      expect(
        await card.locator(".card-bottom a").evaluate((el) => el.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await cards.nth(1).locator(".card-bottom a").click();
    await expect(page).toHaveURL(/\/products\/fixture-premium$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("موديل للمقارنة");
  });
}
