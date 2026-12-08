import { expect, playlistSongs, test } from "./fixtures";

test.describe("starting from songs, artists or a genre", () => {
  test("songs: search, add one, get a playlist named after it", async ({ page }) => {
    await page.goto("/songs");
    await page.getByPlaceholder(/Search a song or artist/).fill("Neon Drive");
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("button", { name: "Add Neon Drive" }).first().click();
    await page.getByRole("button", { name: "Make playlist" }).click();

    await expect(page).toHaveTitle(/Neon Drive/);
    await expect(playlistSongs(page).first()).toBeVisible();
  });

  test("genres: one tap on a genre gives its playlist", async ({ page }) => {
    await page.goto("/genres");
    await page.getByRole("button", { name: "Pop" }).click();
    await expect(page).toHaveURL(/genre=132/);
    await expect(playlistSongs(page).first()).toBeVisible();
  });
});
