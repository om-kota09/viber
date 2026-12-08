import { expect, makeVibePlaylist, playlistSongs, test } from "./fixtures";

test.describe("Tune it and Refine it", () => {
  test("picking an era puts it in the link, so a copied link keeps it", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");
    await page.getByText("Tune it").click();
    await page.getByRole("button", { name: "2000s" }).click();

    await expect(page).toHaveURL(/decade=2000/);
    await expect(page.getByRole("button", { name: "2000s" })).toHaveAttribute("aria-pressed", "true");
    await expect(playlistSongs(page).first()).toBeVisible();
  });

  test("plain words in Refine it change the settings", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");
    await page.getByLabel(/Refine it/).fill("deep cuts");
    await page.getByRole("button", { name: "Refine", exact: true }).click();

    await expect(page).toHaveURL(/mix=deep/);
  });
});
