// The orders Liked songs and Saved playlists can be shown in.

/** Letters compared the way people read them: "beyoncé" next to "Beyonce", "2Pac" before "ABBA". */
const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true }).compare;

export const SONG_ORDERS = {
  newest: "Newest first",
  oldest: "Oldest first",
  artist: "Artist A–Z",
  title: "Song A–Z",
} as const;
export type SongOrder = keyof typeof SONG_ORDERS;

/** Liked songs in the order picked; ties keep newest first. */
export function sortSongs<T extends { title: string; artist: string; likedAt: number }>(
  songs: T[],
  order: SongOrder,
): T[] {
  const newestFirst = [...songs].sort((a, b) => b.likedAt - a.likedAt);
  switch (order) {
    case "newest":
      return newestFirst;
    case "oldest":
      return newestFirst.reverse();
    case "artist":
      return newestFirst.sort((a, b) => byName(a.artist, b.artist) || byName(a.title, b.title));
    case "title":
      return newestFirst.sort((a, b) => byName(a.title, b.title));
  }
}

export const PLAYLIST_ORDERS = {
  newest: "Newest first",
  name: "Name A–Z",
  longest: "Most songs",
} as const;
export type PlaylistOrder = keyof typeof PLAYLIST_ORDERS;

/** Saved playlists in the order picked; ties keep the most recently saved first. */
export function sortPlaylists<T extends { title: string; songs: unknown[]; updatedAt: number }>(
  playlists: T[],
  order: PlaylistOrder,
): T[] {
  const newestFirst = [...playlists].sort((a, b) => b.updatedAt - a.updatedAt);
  switch (order) {
    case "newest":
      return newestFirst;
    case "name":
      return newestFirst.sort((a, b) => byName(a.title, b.title));
    case "longest":
      return newestFirst.sort((a, b) => b.songs.length - a.songs.length);
  }
}

/** Whether `value` is one of `orders`' keys, for reading a <select>. */
export function isOrder<K extends string>(orders: Record<K, string>, value: string): value is K {
  return Object.hasOwn(orders, value);
}
