import { expect, makeVibePlaylist, playlistSongs, test } from "./fixtures";

test.describe("making a playlist from a vibe", () => {
  test("gives 12 songs, each with a fit score and the listener playlists behind it", async ({ page }, testInfo) => {
    await makeVibePlaylist(page, "late night drive");

    await expect(page).toHaveURL(/\/vibe\?v=late(%20|\+)night(%20|\+)drive/);
    await expect(page).toHaveTitle("“late night drive” playlist · Viber");
    await expect(page.getByText(/^12 songs · from \d+ listener playlists/)).toBeVisible();
    await expect(playlistSongs(page)).toHaveCount(12);

    const first = playlistSongs(page).first();
    await expect(first.getByTitle(/^(Strong fit|Good fit|Exploratory pick)$/)).toHaveText(/^Fit: (strong|good|exploratory), \d+%$/);
    await expect(first.getByText(/^in \d+ of \d+ listener playlists$/)).toBeVisible();
    // Wider screens keep the reason under the count; phones leave it to More.
    const reason = /different listeners filed this under “late night drive”/;
    await expect(first.getByText(reason).filter({ visible: true })).toHaveCount(testInfo.project.name === "phone" ? 0 : 1);
    // The listener playlists behind it, and the whole reason, are one tap away, under More.
    await first.getByRole("button", { name: /^More for/ }).click();
    await expect(first.getByText(reason).filter({ visible: true })).toHaveCount(1);
    await expect(first.getByRole("heading", { name: "Found in" })).toBeVisible();
    await expect(first.getByRole("link", { name: /^“.*” \(opens on Deezer\)$/ }).first()).toBeVisible();
    await expect(first.getByRole("link", { name: "How fit works" })).toBeVisible();
  });

  test("Why these songs? shows which listener playlists each song is in, without widening the page", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");
    await page.getByText("Why these songs?").click();

    const grid = page.getByRole("table", { name: "Which listener playlists each song appears in" });
    await expect(grid.locator("tbody tr")).toHaveCount(12);
    // The first song's "in N of M" matches its row's filled squares.
    const count = await playlistSongs(page).first().getByText(/^in \d+ of \d+ listener playlists$/).textContent();
    const hits = Number(count!.match(/^in (\d+)/)![1]);
    await expect(grid.locator("tbody tr").first().getByRole("cell", { name: "in", exact: true })).toHaveCount(hits);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  });

  test("typing a vibe into the home page's box and pressing Enter makes its playlist", async ({ page }) => {
    const vibe = "rainy sunday, kind of sad";
    await page.goto("/");
    await page.getByRole("textbox", { name: "What's the vibe?" }).fill(vibe);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/vibe\?v=rainy/);
    await expect(page.getByText(`Playlist ready: ${vibe}.`)).toBeAttached();
    await expect(playlistSongs(page)).toHaveCount(12);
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

  // Both themes: a button that was wider in dark mode once wrapped Refine it onto two lines there.
  for (const colorScheme of ["light", "dark"] as const) {
    test(`on a phone in ${colorScheme} mode, the songs land where the loading rows were, which have their cover on the left`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "phone", "Measures the phone layout");
      await page.emulateMedia({ colorScheme });
      // "slowly" makes the stand-in Deezer hold its answer; the number keeps the server's cache out
      // of it on a second try, and is short so the title stays on one line.
      const vibe = `slowly ${colorScheme[0]}${Date.now() % 1000}`;
      await page.goto("/vibe");
      await page.getByLabel("What's the vibe?").fill(vibe);
      await page.getByRole("button", { name: "Make playlist" }).click();

      const placeholder = page.locator("ol[aria-hidden='true'] li").first();
      await expect(placeholder).toBeVisible();
      const [cover, firstBar] = await Promise.all([
        placeholder.locator(":scope > span").first().boundingBox(),
        placeholder.locator(":scope > span span").first().boundingBox(),
      ]);
      expect(cover!.x + cover!.width).toBeLessThanOrEqual(firstBar!.x);
      const pageTop = (row: typeof placeholder) => row.evaluate((element) => element.getBoundingClientRect().top + window.scrollY);
      const placeholderTop = await pageTop(placeholder);

      await expect(page.getByText(`Playlist ready: ${vibe}.`)).toBeAttached();
      const songTop = await pageTop(playlistSongs(page).first());
      expect(Math.abs(songTop - placeholderTop)).toBeLessThanOrEqual(40);
    });
  }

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
