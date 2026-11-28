import { test, expect } from "@playwright/test";

test("Native circular motion moves the three frames together and survives a quick reversal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?stats_test=1");
  const hero = page.locator(".home-hero-carousel");
  await expect(hero.locator(".is-central")).toHaveAttribute("style", /perspective/);
  await hero.getByRole("button", { name: "المنتج التالي", exact: true }).press("Enter");
  await expect
    .poll(() =>
      hero
        .locator(".hero-orbit-card")
        .evaluateAll(
          (cards) =>
            cards.filter((card) =>
              card
                .getAnimations()
                .some(
                  (animation) =>
                    animation.effect?.getTiming().duration === 1500 &&
                    (animation.effect as KeyframeEffect).getKeyframes().length === 41,
                ),
            ).length,
        ),
    )
    .toBe(3);
  await hero.getByRole("button", { name: "المنتج السابق", exact: true }).press("Enter");
  await expect(hero.locator(".hero-slide-count")).toHaveText("1 / 3");
  await expect(hero.locator(".hero-photo")).toHaveAttribute("src", /sac.webp/);
  await expect(hero.locator(".hero-product-link")).toHaveAttribute(
    "href",
    "/products/fixture-sabot",
  );
  await expect(hero.locator(".hero-orbit-card")).toHaveCount(3);
});

for (const width of [320, 390, 768, 1440]) {
  test(`Three original photos fill the orbit and the central caption stays attached at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1200 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?stats_test=1");
    const hero = page.locator(".home-hero-carousel");
    await expect(hero.locator(".hero-orbit-card")).toHaveCount(3);
    for (let index = 1; index <= 3; index++) {
      const button = hero.getByRole("button", { name: `عرض المنتج ${index} من 3`, exact: true });
      await button.focus();
      await button.press("Enter");
      const geometry = await hero.evaluate((el) => {
        const stage = el.querySelector(".hero-orbit-stage")!.getBoundingClientRect();
        const centre = el.querySelector(".is-central")!.getBoundingClientRect();
        const photo = el.querySelector(".hero-visual")!.getBoundingClientRect();
        const caption = el.querySelector(".hero-copy")!.getBoundingClientRect();
        const cards = Array.from(el.querySelectorAll(".hero-orbit-card"), (e) =>
          e.getBoundingClientRect(),
        );
        const link = el.querySelector(".hero-product-link")!.getBoundingClientRect();
        return {
          captionGap: Math.abs(caption.top - photo.bottom),
          centred: Math.abs((centre.left + centre.right - stage.left - stage.right) / 2),
          leftGap: Math.min(...cards.map((c) => c.left)) - stage.left,
          rightGap: stage.right - Math.max(...cards.map((c) => c.right)),
          sideCentresClear: cards
            .filter((c) => Math.abs(c.left - centre.left) > 1)
            .every((c) => {
              const x = (c.left + c.right) / 2;
              return x < centre.left - 8 || x > centre.right + 8;
            }),
          captionWithin:
            caption.left >= centre.left &&
            caption.right <= centre.right &&
            caption.bottom <= centre.bottom,
          linkHeight: link.height,
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      expect(geometry.captionGap).toBeLessThan(2);
      expect(geometry.centred).toBeLessThan(1);
      expect(geometry.leftGap).toBeGreaterThanOrEqual(0);
      expect(geometry.rightGap).toBeGreaterThanOrEqual(0);
      expect(geometry.leftGap).toBeLessThan(36);
      expect(geometry.rightGap).toBeLessThan(36);
      expect(geometry.sideCentresClear).toBe(true);
      expect(geometry.captionWithin).toBe(true);
      expect(geometry.linkHeight).toBeGreaterThanOrEqual(44);
      expect(geometry.overflow).toBe(false);
    }
  });
}
