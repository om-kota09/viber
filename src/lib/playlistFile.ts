// What downloaded playlist files (CSV, M3U, the Share as image picture) are called.

/** The title as a file-name word: "Late night drive!" → "late-night-drive", or "" with no letters. */
function playlistSlug(playlistTitle: string): string {
  return playlistTitle
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

/** A file name from the playlist's title: ("Late night drive!", "csv") → "late-night-drive-viber.csv". */
export function playlistFileName(playlistTitle: string, extension: string): string {
  const slug = playlistSlug(playlistTitle);
  return slug ? `${slug}-viber.${extension}` : `viber-playlist.${extension}`;
}

/** The Share as image picture's name: "Late night drive!" → "viber-late-night-drive.png". */
export function playlistImageName(playlistTitle: string): string {
  return `viber-${playlistSlug(playlistTitle) || "playlist"}.png`;
}
