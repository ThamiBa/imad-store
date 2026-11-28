import { test, expect } from "@playwright/test";

for (const [width, height] of [
  [320, 568],
  [320, 667],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1470, 756],
  [1920, 900],
]) {
  test(`The complete hero and product action fit the first screen at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?stats_test=1");
    await page.evaluate(() => document.fonts.ready);
    const hero = page.locator(".home-hero-carousel");
    await expect(hero).toHaveAttribute("style", /--hero-viewport-clearance/);
    if (width >= 1024) await expect(hero).toHaveAttribute("data-landscape-fit", "true");
    for (let selected = 1; selected <= 3; selected++) {
      await hero
        .getByRole("button", { name: `عرض المنتج ${selected} من 3`, exact: true })
        .press("Enter");
      const bounds = await hero.evaluate((el) => {
        const frame = el.getBoundingClientRect();
        const centre = el.querySelector(".is-central")!.getBoundingClientRect();
        const action = el.querySelector(".hero-product-link")!.getBoundingClientRect();
        const copy = el.querySelector<HTMLElement>(".hero-copy")!;
        const dock = document.querySelector(".mobile-dock")?.getBoundingClientRect();
        return {
          bottom: frame.bottom + scrollY,
          limit: innerHeight - (dock?.height ?? 0),
          actionHeight: action.height,
          actionInside:
            action.left >= centre.left &&
            action.right <= centre.right &&
            action.bottom <= centre.bottom,
          copyFits: copy.scrollHeight <= copy.clientHeight + 1,
          cards: el.querySelectorAll(".hero-orbit-card").length,
          sameProduct:
            el.querySelector("h1")!.textContent ===
            el.querySelector(".hero-photo")!.getAttribute("alt"),
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      expect(bounds.bottom).toBeLessThanOrEqual(bounds.limit + 1);
      expect(bounds.actionHeight).toBeGreaterThanOrEqual(44);
      expect(bounds.actionInside).toBe(true);
      expect(bounds.copyFits).toBe(true);
      expect(bounds.cards).toBe(3);
      expect(bounds.sameProduct).toBe(true);
      expect(bounds.overflow).toBe(false);
      await expect(hero.locator(".hero-photo")).toHaveCSS("object-fit", "contain");
    }
  });
}

test("Resizing after scrolling retains the chosen product and the first-screen height budget", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1470, height: 756 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?stats_test=1");
  const hero = page.locator(".home-hero-carousel");
  await expect(hero).toHaveAttribute("data-landscape-fit", "true");
  await hero.getByRole("button", { name: "عرض المنتج 2 من 3", exact: true }).press("Enter");
  const destination = await hero.locator(".hero-product-link").getAttribute("href");
  await page.evaluate(() => scrollTo({ top: 500, behavior: "instant" }));
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(hero).not.toHaveAttribute("data-landscape-fit");
  await expect(hero.locator(".hero-product-link")).toHaveAttribute("href", destination!);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await expect
    .poll(() => hero.evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeLessThan(780);
  await page.setViewportSize({ width: 1470, height: 756 });
  await expect(hero).toHaveAttribute("data-landscape-fit", "true");
  await expect(hero.locator(".hero-product-link")).toHaveAttribute("href", destination!);
  await expect
    .poll(() => hero.evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeLessThan(756);
});

test("The compact 3D rotation smoothly exchanges the central and supporting frame widths", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1470, height: 756 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?stats_test=1");
  const hero = page.locator(".home-hero-carousel");
  await expect(hero).toHaveAttribute("data-landscape-fit", "true");
  await expect(hero.locator(".is-central")).toHaveAttribute("style", /perspective/);
  await hero.getByRole("button", { name: "المنتج التالي", exact: true }).press("Enter");
  await expect
    .poll(() =>
      hero.locator(".hero-orbit-card").evaluateAll(
        (cards) =>
          cards.filter((card) =>
            card.getAnimations().some((animation) => {
              const frames = (animation.effect as KeyframeEffect).getKeyframes();
              return (
                animation.effect?.getTiming().duration === 1500 &&
                frames.length === 41 &&
                frames[0].width !== frames.at(-1)?.width
              );
            }),
          ).length,
      ),
    )
    .toBe(2);
  await expect(hero.locator(".hero-slide-count")).toHaveText("2 / 3");
  await expect
    .poll(() =>
      hero
        .locator(".hero-orbit-card")
        .evaluateAll((cards) => cards.flatMap((card) => card.getAnimations()).length),
    )
    .toBe(0);
  expect(await hero.evaluate((el) => el.getBoundingClientRect().bottom + scrollY)).toBeLessThan(
    756,
  );
});

test("A very short landscape phone keeps readable controls available by scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?stats_test=1");
  const hero = page.locator(".home-hero-carousel");
  await expect(hero).toHaveAttribute("style", /--hero-viewport-clearance/);
  await expect(hero).not.toHaveAttribute("data-landscape-fit");
  const copy = hero.locator(".hero-copy");
  expect(await copy.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  const action = hero.locator(".hero-product-link");
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport({ ratio: 1 });
  expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
