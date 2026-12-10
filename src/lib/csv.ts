// A playlist as a CSV file (title, artist, album), to open in a spreadsheet or import elsewhere.

export interface CsvSong {
  title: string;
  artist: string;
  /** Every Deezer song has one, but a playlist saved by an older version might not. */
  album?: string;
}

/**
 * One CSV cell. Commas, quotes and line breaks are wrapped in quotes (quotes doubled), and a
 * cell starting with = + - @ or a tab gets a leading ' so a spreadsheet shows it as text
 * instead of running it as a formula.
 */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * The songs as CSV with a header row and Windows line endings. It starts with a byte order mark
 * so Excel reads accents and other scripts as UTF-8 rather than garbling them.
 */
export function playlistCsv(songs: CsvSong[]): string {
  const rows = [["Title", "Artist", "Album"], ...songs.map((song) => [song.title, song.artist, song.album ?? ""])];
  return "﻿" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** A file name from the playlist's title: "Late night drive!" → "late-night-drive-viber.csv". */
export function csvFileName(playlistTitle: string): string {
  const slug = playlistTitle
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug ? `${slug}-viber.csv` : "viber-playlist.csv";
}
