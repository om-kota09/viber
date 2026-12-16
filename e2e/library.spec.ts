import { expect, makeVibePlaylist, playlistSongs, test } from "./fixtures";

test.describe("liking and saving", () => {
  test("a liked song shows up on Liked songs, and Unlike takes it off", async ({ page }) => {
    await makeVibePlaylist(page, "rainy sunday morning");
    const first = playlistSongs(page).first();
    const title = await first.locator("[class*=trackName]").innerText();

    const vote = page.waitForResponse("**/api/feedback");
    await first.getByRole("button", { name: /^Like\b/ }).click();
    expect((await vote).status(), "the server accepts the vote").toBe(200);
    await expect(first.getByRole("button", { name: /^Like\b/ })).toHaveAttribute("aria-pressed", "true");

    await page.goto("/liked");
    await expect(page.getByText("1 song · newest first")).toBeVisible();
    // The title link, not the hidden copies that tell screen readers which song a button acts on.
    const likedTitle = page.locator("[class*=trackName]").getByText(title, { exact: true });
    await expect(likedTitle).toBeVisible();

    await page.getByRole("button", { name: /Unlike/ }).click();
    await expect(likedTitle).toHaveCount(0);
  });

  test("a saved playlist is listed under Saved after a reload", async ({ page }) => {
    await makeVibePlaylist(page, "chill study");
    await page.getByRole("button", { name: "Save playlist" }).click();
    await expect(page.getByRole("button", { name: "✓ Saved" })).toBeVisible();

    await page.goto("/saved");
    await page.reload();
    await expect(page.getByText(/chill study/i).first()).toBeVisible();
  });
});
