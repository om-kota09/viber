import { expect, test as base, type Page } from "@playwright/test";

/**
 * Every test is its own returning visitor: the first-visit tutorial doesn't cover the page, and
 * its votes count against its own limit of 30 a minute (all tests come from this computer, so
 * without a separate address they shared one limit and later likes were refused).
 */
export const test = base.extend({
  page: async ({ page }, providePage, testInfo) => {
    await page.context().setExtraHTTPHeaders({
      "x-forwarded-for": `e2e-${testInfo.testId}-${testInfo.repeatEachIndex}-${testInfo.retry}`,
    });
    await page.addInitScript(() => window.localStorage.setItem("voober.tutorial", "done"));
    // The tests talk only to this computer (the app and the fake Deezer and ReccoBeats). Anything
    // else, such as a real Supabase project baked into the build, is refused and fails the test.
    const leftThisComputer: string[] = [];
    await page.context().route(
      (url) => url.hostname !== "localhost" && url.hostname !== "127.0.0.1",
      (route) => {
        leftThisComputer.push(route.request().url());
        return route.abort("blockedbyclient");
      },
    );
    await providePage(page);
    expect(leftThisComputer, "requests that left this computer").toEqual([]);
  },
});

export { expect };

/** The songs in the playlist on screen, in order. */
export function playlistSongs(page: Page) {
  return page.locator("ol li").filter({ has: page.getByRole("button", { name: /^Like\b/ }) });
}

/** Makes a playlist from a vibe on the Vibe page and waits for it. */
export async function makeVibePlaylist(page: Page, vibe: string) {
  await page.goto("/vibe");
  await page.getByLabel("What's the vibe?").fill(vibe);
  await page.getByRole("button", { name: "Make playlist" }).click();
  await expect(page.getByText(`Playlist ready: ${vibe}.`)).toBeAttached();
}
