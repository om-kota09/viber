import { expect, makeVibePlaylist, playlistSongs, test } from "./fixtures";

test("a shared link opens the same playlist for someone else", async ({ page, browser }) => {
  await makeVibePlaylist(page, "late night drive");
  const songs = await playlistSongs(page).allInnerTexts();
  // The vibe reaches the address bar just after the playlist shows; copy the link once it has.
  await expect(page).toHaveURL(/\?v=late/);
  const link = page.url();

  const friend = await browser.newContext();
  const friendPage = await friend.newPage();
  await friendPage.addInitScript(() => window.localStorage.setItem("voober.tutorial", "done"));
  await friendPage.goto(link);
  await expect(playlistSongs(friendPage)).toHaveCount(12);
  expect(await playlistSongs(friendPage).first().innerText()).toBe(songs[0]);
  await friend.close();
});
