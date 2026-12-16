import { expect, makeVibePlaylist, playlistSongs, test } from "./fixtures";

test.describe("making a playlist from a vibe", () => {
  test("gives 12 songs, each with a fit score and the listener playlists behind it", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");

    await expect(page).toHaveURL(/\/vibe\?v=late(%20|\+)night(%20|\+)drive/);
    await expect(page).toHaveTitle("“late night drive” playlist · Viber");
    await expect(page.getByText(/^12 songs · from \d+ listener playlists/)).toBeVisible();
    await expect(playlistSongs(page)).toHaveCount(12);

    const first = playlistSongs(page).first();
    await expect(first.getByTitle(/^(Strong fit|Good fit|Exploratory pick)$/)).toHaveText(/^Fit: (strong|good|exploratory), \d+%$/);
    await expect(first.getByText(/different listeners filed this under “late night drive”/)).toBeVisible();
    // The listener playlists behind it are one tap away, under More.
    await first.getByRole("button", { name: /^More for/ }).click();
    await expect(first.getByRole("heading", { name: "Found in" })).toBeVisible();
    await expect(first.getByRole("link", { name: /^“/ }).first()).toBeVisible();
  });

  test("fits at least four songs on a phone screen", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "Measures the phone layout");
    await makeVibePlaylist(page, "late night drive");
    const rows = playlistSongs(page);
    await rows.first().evaluate((row) => row.scrollIntoView({ block: "start" }));

    const height = page.viewportSize()!.height;
    const tops = await rows.evaluateAll((all) => all.map((row) => row.getBoundingClientRect().top));
    expect(tops.filter((top) => top >= 0 && top < height).length).toBeGreaterThanOrEqual(4);
  });

  test("a vibe nobody has made a playlist for says so instead of showing an empty list", async ({ page }) => {
    await page.goto("/vibe");
    await page.getByLabel("What's the vibe?").fill("zzz");
    await page.getByRole("button", { name: "Make playlist" }).click();

    await expect(page.getByRole("paragraph").filter({ hasText: "No listener playlists matched “zzz”." })).toBeVisible();
    await expect(playlistSongs(page)).toHaveCount(0);
  });

  test("an example vibe makes a playlist in one tap", async ({ page }) => {
    await page.goto("/vibe");
    await page.getByRole("button", { name: "gym hype" }).click();
    await expect(page.getByText("Playlist ready: gym hype.")).toBeAttached();
    await expect(playlistSongs(page)).toHaveCount(12);
  });
});
