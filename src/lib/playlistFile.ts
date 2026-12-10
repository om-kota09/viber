// What downloaded playlist files (CSV, M3U) are called.

/** A file name from the playlist's title: ("Late night drive!", "csv") → "late-night-drive-viber.csv". */
export function playlistFileName(playlistTitle: string, extension: string): string {
  const slug = playlistTitle
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug ? `${slug}-viber.${extension}` : `viber-playlist.${extension}`;
}
