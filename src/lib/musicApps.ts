// "Open in…": links to a song's search page in other music apps. These apps
// don't let a site add songs without their own developer setup and sign-in,
// but their search pages are public, so one tap gets you to the song there.

export interface MusicAppLink {
  app: string;
  url: string;
}

/** "Here Comes The Sun (Remastered 2009)" → "Here Comes The Sun", so searches find the song itself. */
export function searchableTitle(title: string): string {
  const cleaned = title
    .replace(/\s*[([][^)\]]*\b(remaster\w*|version|edit|mono|stereo|live|mix|deluxe|from)\b[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+(\d{4}\s+)?remaster(ed)?.*$/i, "")
    .trim();
  return cleaned || title;
}

export function musicAppLinks(title: string, artist: string): MusicAppLink[] {
  const query = encodeURIComponent(`${searchableTitle(title)} ${artist}`);
  return [
    { app: "Spotify", url: `https://open.spotify.com/search/${query}` },
    { app: "Apple Music", url: `https://music.apple.com/us/search?term=${query}` },
    { app: "YouTube Music", url: `https://music.youtube.com/search?q=${query}` },
  ];
}

/**
 * Songs as "Artist - Title" lines, the way TuneMyMusic reads a pasted list: no playlist name or
 * numbers, which it would take for songs of their own.
 */
export function importList(songs: { title: string; artist: string }[]): string {
  return songs.map((song) => `${song.artist} - ${searchableTitle(song.title)}`).join("\n");
}

/** TuneMyMusic's free pages that turn a pasted song list into a playlist in each app. */
export const EXPORT_PAGES: MusicAppLink[] = [
  { app: "Spotify", url: "https://www.tunemymusic.com/transfer/freetext-to-spotify" },
  { app: "Apple Music", url: "https://www.tunemymusic.com/transfer/freetext-to-apple-music" },
  { app: "YouTube Music", url: "https://www.tunemymusic.com/transfer/freetext-to-youtube-music" },
];
