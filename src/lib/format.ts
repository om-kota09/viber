/** A song's length, like a player shows it: "3:07". */
export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/** How many songs, in words: "1 song", "12 songs". */
export function songCount(count: number): string {
  return count === 1 ? "1 song" : `${count} songs`;
}

/** A whole playlist's length, in words, so long ones don't look like a clock: "40 min", "3 hr 42 min". */
export function formatPlaylistLength(totalSeconds: number): string {
  const totalMinutes = Math.round(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`;
}

/** A playlist as plain text, one numbered "Title – Artist" per line, to paste anywhere. */
export function formatSongList(title: string, songs: { title: string; artist: string }[]): string {
  const lines = songs.map((song, index) => `${index + 1}. ${song.title} – ${song.artist}`);
  return [`${title} (made with VooBer)`, ...lines].join("\n");
}

export const MAX_PLAYLIST_TITLE_LENGTH = 80;

/**
 * The first `length` characters of a text, one fewer when the cut would split an emoji (or
 * another character stored as two halves) and leave half of it, which shows as "�".
 */
function cutText(text: string, length: number): string {
  const cut = text.slice(0, length);
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}

/** A playlist name as typed, tidied (spaces trimmed and squeezed); null when it's blank. */
export function cleanPlaylistTitle(text: string): string | null {
  const cleaned = cutText(text.replace(/\s+/g, " ").trim(), MAX_PLAYLIST_TITLE_LENGTH).trim();
  return cleaned || null;
}

/** Lowercase without accents, so "Beyoncé" matches "beyonce". */
function forMatching(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/**
 * The songs whose title, artist or album contain every word typed, ignoring
 * case and accents ("weeknd blinding" finds "Blinding Lights – The Weeknd").
 */
export function filterSongs<T extends { title: string; artist: string; album: string }>(songs: T[], query: string): T[] {
  const words = forMatching(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return songs;
  return songs.filter((song) => {
    const haystack = forMatching(`${song.title} ${song.artist} ${song.album}`);
    return words.every((word) => haystack.includes(word));
  });
}

const MAX_SHARED_VIBE_LENGTH = 60;

/**
 * The vibe from a shared link's ?v=, tidied for a page title: spaces
 * collapsed, long vibes cut at a word with "…", and null when there's none.
 */
export function sharedVibe(value: string | string[] | undefined): string | null {
  const vibe = (Array.isArray(value) ? value[0] : value)?.replace(/\s+/g, " ").trim();
  if (!vibe) return null;
  if (vibe.length <= MAX_SHARED_VIBE_LENGTH) return vibe;
  const cut = cutText(vibe, MAX_SHARED_VIBE_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > MAX_SHARED_VIBE_LENGTH / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Shortens a listener playlist's name for a one-line mention, cutting at a word when it can. */
export function shortPlaylistName(title: string, maxLength = 32): string {
  const name = title.replace(/\s+/g, " ").trim();
  if (name.length <= maxLength) return name;
  const cut = cutText(name, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
