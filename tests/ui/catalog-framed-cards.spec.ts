import { test, expect } from "@playwright/test";

for (const width of [320, 390, 768, 1440]) {
  for (const category of [false, true]) {
    test(`Framed ${category ? "category" : "catalogue"} cards preserve merchandise at ${width}px`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height: 1000 });
      const writes: string[] = [];
      await page.route("**/api/**", (route) => {
        if (new URL(route.request().url()).pathname === "/api/analytics/events")
          return route.fulfill({ status: 204 });
        if (route.request().method() !== "GET") {
          writes.push(route.request().url());
          return route.fulfill({ status: 405 });
        }
        return route.continue();
      });
      await page.goto(
        `/shop?search=framed-fixture${category ? "&category=manteau-femme" : ""}&stats_test=1`,
      );
      const cards = page.locator(".shop-page .catalog-card-framed");
      await expect(cards).toHaveCount(4);
      const columns = await cards
        .first()
        .locator("..")
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
      expect(columns).toBe(width < 768 ? 2 : width < 1024 ? 3 : 4);
      await expect(cards.first().locator(".catalog-card-image img")).toHaveAttribute(
        "src",
        /\/images\/catalogue-test\/sac.webp$/,
      );
      await expect(cards.first().locator(".product-current-price")).toHaveText("230,00 MAD");
      await expect(cards.first().locator("del")).toContainText("280,00 MAD");
      await expect(cards.first().locator(".product-shipping-badge")).toBeVisible();
      await expect(cards.nth(2).locator(".quantity-card-hint")).toContainText("90,00 MAD");
      for (const card of await cards.all()) {
        await expect(card).toHaveCSS("border-top-width", "1px");
        await expect(card.locator(".catalog-card-image img")).toHaveCSS("object-fit", "contain");
        await expect(card.locator(".product-option-preview")).toContainText("الألوان");
        await expect(card.locator(".product-size-preview")).toBeVisible();
        const geometry = await card.evaluate((el) => {
          const outer = el.getBoundingClientRect();
          const inside = [
            ".catalog-card-image",
            ".card-title-row",
            ".card-price",
            ".product-option-preview",
            ".card-bottom a",
          ].every((selector) => {
            const r = el.querySelector(selector)!.getBoundingClientRect();
            return (
              r.left >= outer.left &&
              r.right <= outer.right + 1 &&
              r.top >= outer.top &&
              r.bottom <= outer.bottom + 1
            );
          });
          const amount = el.querySelector(".product-current-price")!.getBoundingClientRect();
          return {
            inside,
            priceCentred: Math.abs((amount.left + amount.right - outer.left - outer.right) / 2) < 1,
            actionHeight: el.querySelector(".card-bottom a")!.getBoundingClientRect().height,
          };
        });
        expect(geometry.inside).toBe(true);
        expect(geometry.priceCentred).toBe(true);
        expect(geometry.actionHeight).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await cards.first().scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath(`framed-${category ? "category" : "catalogue"}-${width}.png`),
      });
      expect(writes).toEqual([]);
    });
  }
}

test("Framed category card retains its filtered color photo, selected size and return journey", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const query = "search=framed-fixture&category=manteau-femme&size=44&color=%23804000";
  await page.goto(`/shop?${query}&stats_test=1`);
  const card = page.locator(".catalog-card-framed");
  await expect(card).toHaveCount(1);
  await expect(card.locator(".catalog-card-image img")).toHaveAttribute(
    "src",
    /\/images\/catalogue-test\/abaya.webp$/,
  );
  await expect(card.locator(".product-size-preview")).toContainText("44");
  await card.locator(".card-bottom a").click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/products/fixture-framed-sabot" &&
      url.searchParams.get("size") === "44" &&
      url.searchParams.get("color") === "#804000",
  );
  // A filtered link preserves the requested variant; the shopper still confirms their size.
  await page.getByRole("button", { name: "44", exact: true }).click();
  await expect(page.getByRole("button", { name: "44", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("link", { name: "العودة إلى النتائج", exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/shop" &&
      url.hash === "#catalog-results" &&
      url.searchParams.get("category") === "manteau-femme" &&
      url.searchParams.get("size") === "44" &&
      url.searchParams.get("color") === "#804000",
  );
  await expect(page.locator(".catalog-card-framed")).toHaveCount(1);
});
