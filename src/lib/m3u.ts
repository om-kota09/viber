// A playlist as an M3U file, the plain playlist format music players and playlist-transfer sites
// read. Each song is a "#EXTINF:seconds,Artist - Title" line followed by its Deezer song page.

import { playlistFileName } from "./playlistFile";

export interface M3uSong {
  id: number;
  title: string;
  artist: string;
  durationSeconds?: number;
}

/** One line of text: line breaks and other control characters would start a new entry, so they become spaces. */
function oneLine(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

/**
 * The songs as an extended M3U playlist (UTF-8, so it's saved as .m3u8). Songs link to their
 * Deezer page, built from the song's id rather than a stored link, so a file can only ever point
 * at deezer.com. A song with no known length gets -1, M3U's "unknown".
 */
export function playlistM3u(playlistTitle: string, songs: M3uSong[]): string {
  const lines = ["#EXTM3U", `#PLAYLIST:${oneLine(playlistTitle)}`];
  for (const song of songs) {
    if (!Number.isSafeInteger(song.id) || song.id <= 0) continue;
    const seconds =
      song.durationSeconds !== undefined && Number.isFinite(song.durationSeconds) && song.durationSeconds > 0
        ? Math.round(song.durationSeconds)
        : -1;
    lines.push(`#EXTINF:${seconds},${oneLine(song.artist)} - ${oneLine(song.title)}`);
    lines.push(`https://www.deezer.com/track/${song.id}`);
  }
  return lines.join("\n") + "\n";
}

/** "Late night drive!" → "late-night-drive-viber.m3u8". */
export function m3uFileName(playlistTitle: string): string {
  return playlistFileName(playlistTitle, "m3u8");
}
