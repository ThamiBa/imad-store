import { test, expect, type Page } from "@playwright/test";
import { defaultSiteContent } from "@imad-store/shared";

async function prepare(page: Page) {
  await page.addInitScript(() => localStorage.setItem("adminToken", "isolated-couture"));
  const products = Array.from({ length: 4 }, (_, i) => ({
    id: "2".repeat(23) + (i + 1),
    slug: `couture-${i + 1}`,
    nameAr: `قطعة ${i + 1}`,
    nameFr: `Article ${i + 1}`,
    price: 150 + i * 10,
    status: "ACTIVE",
    images: ["/images/catalogue-test/abaya.webp"],
    variants: [{ id: "v" + i, color: "#111111", size: "M", stock: 3 }],
  }));
  const originals = JSON.stringify(products.map((p) => p.images));
  let content = {
    ...defaultSiteContent,
    heroLayout: "couture" as const,
    heroProductMode: "manual" as const,
    heroProductIds: products.map((p) => p.id),
    heroProductVisuals: [{ productId: products[0].id, image: "/images/couture/studio.jpg" }],
  };
  let revision = 0;
  const writes: string[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    if (req.method() !== "GET") {
      writes.push(path);
      if (path === "/api/uploads")
        return route.fulfill({
          json: { success: true, data: { url: "/uploads/" + "c".repeat(64) + ".webp" } },
        });
      if (path === "/api/content/draft") {
        content = req.postDataJSON().content;
        revision++;
        return route.fulfill({ json: { success: true } });
      }
      return route.fulfill({ status: 405 });
    }
    const data =
      path === "/api/content/admin"
        ? { draft: content, published: defaultSiteContent, revision, canRollback: false }
        : path.includes("products")
          ? products
          : [];
    return route.fulfill({
      json: {
        success: true,
        data,
        total: Array.isArray(data) ? data.length : 0,
        totalPages: 1,
        page: 1,
        unread: 0,
      },
    });
  });
  await page.goto("/admin?tab=content");
  return {
    products,
    originals,
    writes,
    get content() {
      return content;
    },
  };
}
for (const width of [390, 1440]) {
  test(`Couture resumes after pointer selection but keeps an explicit pause at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const fixture = await prepare(page);
    await page.clock.install();
    await page.getByRole("button", { name: "Aperçu du brouillon", exact: true }).click();
    const hero = page.locator(".couture-hero");
    await hero.scrollIntoViewIfNeeded();
    await hero.getByRole("button", { name: "تشغيل العرض التلقائي", exact: true }).click();
    await page.mouse.move(1, 1);
    await expect(hero).toHaveAttribute("data-rotation-state", "playing");
    await hero.getByRole("button", { name: "عرض المنتج 2 من 4", exact: true }).click();
    await expect(hero).toHaveAttribute("data-active", fixture.products[1].id);
    await expect(hero).toHaveAttribute("data-rotation-state", "paused");
    await expect(
      hero.getByRole("button", { name: "إيقاف العرض التلقائي", exact: true }),
    ).toBeVisible();
    await page.clock.fastForward(10_100);
    await expect(hero).toHaveAttribute("data-rotation-state", "playing");
    await page.clock.fastForward(6_600);
    await expect(hero).toHaveAttribute("data-active", fixture.products[2].id);
    // Reveal the deliberately transient control before requesting a persistent pause.
    await hero.getByRole("button", { name: "عرض المنتج 3 من 4", exact: true }).click();
    await hero.getByRole("button", { name: "إيقاف العرض التلقائي", exact: true }).click();
    await page.mouse.move(1, 1);
    await page.clock.fastForward(20_000);
    await expect(hero).toHaveAttribute("data-active", fixture.products[2].id);
    await expect(hero).toHaveAttribute("data-rotation-state", "paused");
    await hero.getByRole("button", { name: "تشغيل العرض التلقائي", exact: true }).click();
    await page.mouse.move(1, 1);
    await expect(hero).toHaveAttribute("data-rotation-state", "playing");
    await expect(hero.locator(".couture-colors-label")).toHaveText("الألوان المتوفرة");
    expect(fixture.writes).toEqual([]);
  });
  test(`Couture shows a newly selected fourth product with its own metadata at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const fixture = await prepare(page);
    await page.getByRole("button", { name: "Aperçu du brouillon", exact: true }).click();
    const hero = page.locator(".couture-hero");
    await expect(hero).toHaveAttribute("data-count", "4");
    await expect(hero.locator(".couture-figure")).toHaveCount(4);
    await hero.getByRole("button", { name: "عرض المنتج 4 من 4", exact: true }).press("Enter");
    await expect(hero.locator(".couture-info h1")).toHaveAttribute("aria-label", "قطعة 4");
    await expect(hero.locator(".couture-price-row strong")).toContainText("180");
    await expect(hero.locator(".couture-discover")).toHaveAttribute("href", "/products/couture-4");
    const framing = await hero.evaluate((element) => ({
      hero: element.getBoundingClientRect().toJSON(),
      image: element
        .querySelector('.couture-figure[data-slot="0"] img')!
        .getBoundingClientRect()
        .toJSON(),
    }));
    expect(framing.image.top).toBeGreaterThanOrEqual(framing.hero.top);
    expect(framing.image.bottom).toBeLessThanOrEqual(framing.hero.bottom + 1);
    const ids = await hero
      .locator(".couture-figure")
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-product-id")));
    expect(new Set(ids).size).toBe(4);
    expect(fixture.writes).toEqual([]);
    expect(JSON.stringify(fixture.products.map((p) => p.images))).toBe(fixture.originals);
  });
  test(`A dedicated hero upload changes only its matching product at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const fixture = await prepare(page);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+kFqoAAAAASUVORK5CYII=",
      "base64",
    );
    await page
      .getByLabel("Photo dédiée au bandeau · Article 4", { exact: true })
      .setInputFiles({ name: "silhouette.png", mimeType: "image/png", buffer: png });
    await expect(
      page.getByText("Photo ajoutée au brouillon. Vérifiez l’aperçu avant de publier.", {
        exact: true,
      }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Enregistrer le brouillon", exact: true }).click();
    await expect(
      page.getByText("Brouillon enregistré. Les visiteurs ne le voient pas.", { exact: true }),
    ).toBeVisible();
    expect(fixture.content.heroProductVisuals).toEqual([
      { productId: fixture.products[0].id, image: "/images/couture/studio.jpg" },
      { productId: fixture.products[3].id, image: "/uploads/" + "c".repeat(64) + ".webp" },
    ]);
    expect(fixture.writes).toEqual(["/api/uploads", "/api/content/draft"]);
    expect(JSON.stringify(fixture.products.map((p) => p.images))).toBe(fixture.originals);
  });
}
