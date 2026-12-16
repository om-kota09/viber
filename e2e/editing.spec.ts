import type { Page } from "@playwright/test";
import { expect, makeVibePlaylist, playlistSongs, test } from "./fixtures";

/** The Deezer ids of the songs on screen, in order. */
function songIds(page: Page): Promise<string[]> {
  return page.locator("ol li [data-play]").evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-play")!));
}

async function refine(page: Page, words: string) {
  await page.getByLabel("Refine it").fill(words);
  await page.getByRole("button", { name: "Refine", exact: true }).click();
}

test.describe("editing a playlist in place", () => {
  test("Pin keeps a song while New picks swaps the rest, and Undo brings them back", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");
    const before = await songIds(page);

    // Pin waits under the song's More.
    const second = playlistSongs(page).nth(1);
    await second.getByRole("button", { name: /^More for/ }).click();
    await second.getByRole("button", { name: /^Pin\b/ }).click();
    await expect(second.getByRole("button", { name: /^Pinned/ })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "New picks" }).click();

    await expect(page.getByText(/^New picks: swapped 11 songs, kept 1 song you pinned\./)).toBeVisible();
    const after = await songIds(page);
    expect(after[1]).toBe(before[1]);
    expect(after.filter((id, index) => index !== 1 && before.includes(id))).toEqual([]);

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("Brought back the songs from before.")).toBeVisible();
    expect(await songIds(page)).toEqual(before);
  });

  test("Refine it “keep the first 5” keeps those and swaps the rest without remaking the playlist", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");
    const before = await songIds(page);

    await refine(page, "keep the first 5");

    await expect(page.getByText(/^Swapped 7 songs, kept 5 songs\./)).toBeVisible();
    const after = await songIds(page);
    expect(after.slice(0, 5)).toEqual(before.slice(0, 5));
    expect(after.slice(5).filter((id) => before.includes(id))).toEqual([]);
    await expect(page).toHaveURL(/\/vibe\?v=late(%20|\+)night(%20|\+)drive$/);
  });

  test("Refine it “make it build” orders the same songs from calmest to most energetic", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");
    const before = await songIds(page);

    await refine(page, "make it build");

    await expect(page.getByText(/^Ordered from calmest to most energetic\./)).toBeVisible();
    const after = await songIds(page);
    expect([...after].sort()).toEqual([...before].sort());
    // The fake ReccoBeats gives song n an energy of (n % 10) / 10.
    const energies = after.map((id) => (Number(id) % 10) / 10);
    expect(energies).toEqual([...energies].sort((a, b) => a - b));
  });

  test("the energy shape's Build orders the songs calmest first, with Undo", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");
    const before = await songIds(page);

    await expect(page.getByRole("img", { name: / of \d+ measured$/ })).toBeVisible();
    await page.getByRole("button", { name: "Build", exact: true }).click();

    await expect(page.getByRole("img", { name: /^Builds / })).toBeVisible();
    const energies = (await songIds(page)).map((id) => (Number(id) % 10) / 10);
    expect(energies).toEqual([...energies].sort((a, b) => a - b));
    await page.getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => songIds(page)).toEqual(before);
  });

  test("Why these songs? says how the playlist was made", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");

    await page.getByText("Why these songs?").click();

    await expect(page.getByText(/^Viber looked through \d+ listener playlists\./)).toBeVisible();
    await expect(page.getByText("They're listed best fit first.")).toBeVisible();
  });

  test("Save names the playlist like a title", async ({ page }) => {
    await makeVibePlaylist(page, "late night drive");

    await page.getByRole("button", { name: /Save/ }).first().click();

    await expect(page.getByText("Saved “Late Night Drive”. Find it under Saved.")).toBeVisible();
  });
});
