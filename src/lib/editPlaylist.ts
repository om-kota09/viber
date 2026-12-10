// Changes to a saved playlist's songs: moving one up or down, and taking one out.

/** A copy of `songs` with the one at `index` moved one place up (-1) or down (+1); unchanged at the ends. */
export function moveSong<T>(songs: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= songs.length || target < 0 || target >= songs.length) return songs;
  const next = [...songs];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** A copy of `songs` without the song with this id. */
export function withoutSong<T extends { id: number }>(songs: T[], id: number): T[] {
  return songs.filter((song) => song.id !== id);
}

/** `songs` with `song` put back at `index` (or at the end if the list got shorter), for Undo. */
export function withSongAt<T extends { id: number }>(songs: T[], song: T, index: number): T[] {
  if (songs.some((existing) => existing.id === song.id)) return songs;
  const next = [...songs];
  next.splice(Math.min(index, next.length), 0, song);
  return next;
}
