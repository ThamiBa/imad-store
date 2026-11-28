import { test, expect } from "@playwright/test";
for (const width of [390, 768, 1440]) {
  test(`Public reviewer is synthetic, usable and does not read a real account at ${width}px`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const protectedReads: string[] = [];
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (!["127.0.0.1", "localhost"].includes(url.hostname)) return route.abort();
      if (/^\/api\/(?:auth|media-buyer|orders|pos)(?:\/|$)/.test(url.pathname)) {
        protectedReads.push(url.pathname);
        return route.fulfill({ status: 401, json: { success: false } });
      }
      return route.continue();
    });
    await page.goto("/meta-review");
    await expect(
      page.getByRole("heading", { name: "Media Buyer — Espace de démonstration Meta" }),
    ).toBeVisible();
    await expect(page.getByRole("note")).toContainText("Données entièrement fictives");
    await expect(page.getByText("API simulée / واجهة تجريبية", { exact: true })).toBeVisible();
    const table = page.getByRole("region", { name: "Performances par publicité" });
    await expect(table.getByRole("row")).toHaveCount(3);
    await page
      .getByRole("combobox", { name: "Campagne", exact: true })
      .selectOption("900000000000021");
    await page.getByRole("button", { name: "Afficher", exact: true }).click();
    await expect(table.getByRole("row")).toHaveCount(2);
    await expect(table).toContainText("300,00");
    await expect(page.getByText("Réglages Media Buyer", { exact: true })).toHaveCount(0);
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expect(page.locator('script[src*="facebook.net"]')).toHaveCount(0);
    expect(protectedReads).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}
test("Public privacy and deletion instructions are linked and require a verified request, not a public purge", async ({
  page,
}) => {
  await page.goto("/privacy/media-buyer");
  await expect(
    page.getByRole("heading", { name: "Confidentialité — Media Buyer et données Meta" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "instructions de suppression des données Meta" }).click();
  await expect(
    page.getByRole("heading", { name: "Demander la suppression de vos données" }),
  ).toBeVisible();
  await expect(page.getByText(/ne déclenche aucune suppression anonyme/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Contacter l’équipe pour une demande" }),
  ).toHaveAttribute("href", "/contact");
  await expect(page.getByRole("main").locator("form")).toHaveCount(0);
});
