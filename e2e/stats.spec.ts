import type { Page } from "@playwright/test";
import { expect, makeVibePlaylist, test } from "./fixtures";

/** A total from the stats page's "Last 30 days" list, like "Playlists made: 3". */
async function total(page: Page, label: string): Promise<number> {
  const text = await page.getByRole("listitem").filter({ hasText: new RegExp(`^${label}: [0-9]+$`) }).innerText();
  return Number(text.split(": ")[1]);
}

test.describe("usage stats", () => {
  test("need the key, then count a playlist made and a save", async ({ page }) => {
    await page.goto("/stats");
    await page.getByLabel("Stats key").fill("wrong");
    await page.getByRole("button", { name: "Show stats" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "That isn't the key" })).toBeVisible();

    await page.getByLabel("Stats key").fill("e2e-stats-key");
    await page.getByRole("button", { name: "Show stats" }).click();
    await expect(page.getByRole("heading", { name: /^Today/ })).toBeVisible();
    // Other tests run alongside and add their own counts, so compare before and after.
    const playlistsBefore = await total(page, "Playlists made");
    const savesBefore = await total(page, "Saves");

    await makeVibePlaylist(page, "golden hour");
    const saved = page.waitForResponse(
      (response) => response.url().endsWith("/api/events") && response.request().postData()?.includes('"save"') === true,
    );
    await page.getByRole("button", { name: "💾 Save playlist" }).click();
    expect((await saved).status()).toBe(200);

    await page.goto("/stats");
    expect(await total(page, "Playlists made")).toBeGreaterThan(playlistsBefore);
    expect(await total(page, "Saves")).toBeGreaterThan(savesBefore);
  });

  test("count nothing from a browser sending Global Privacy Control", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { value: true }));
    const events: string[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/events")) events.push(request.url());
    });
    await makeVibePlaylist(page, "gym hype");
    await page.getByRole("button", { name: "💾 Save playlist" }).click();
    await expect(page.getByRole("button", { name: "✓ Saved" })).toBeVisible();
    expect(events).toEqual([]);
  });
});
