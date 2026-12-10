// "Tuned to your likes": in this listener's browser only, songs by artists they've liked move up
// a playlist, and a few more of those artists' songs swap in from its backups. Fit scores don't
// change, only the order, and the shared ranking everyone gets stays as it is.

import { artistKey } from "./feedback";
import type { RecommendedTrack, VibePlaylist } from "./recommend";

/** How many places a song by a liked artist moves up: enough to notice, not enough to put a weak fit first. */
export const TASTE_LIFT = 3;
/** At most this many backups by liked artists replace the lowest-ranked songs. */
export const MAX_SWAP_INS = 3;

/** The artists of these liked songs, as tuneToTaste compares them. */
export function likedArtistKeys(likedSongs: Iterable<{ artist: string }>): Set<string> {
  return new Set([...likedSongs].map((song) => artistKey(song.artist)));
}

/** Whether any song in the playlist or its backups is by an artist this listener has liked. */
export function hasLikedArtists(playlist: VibePlaylist, likedArtists: ReadonlySet<string>): boolean {
  return [...playlist.tracks, ...playlist.reserve].some((track) => likedArtists.has(artistKey(track.artist)));
}

/**
 * The playlist with songs by liked artists moved up TASTE_LIFT places and up to MAX_SWAP_INS of
 * their songs swapped in from the backups for the lowest-ranked other songs (which go to the
 * front of the backups, so Trash brings them back first). Unchanged when nothing would move.
 */
export function tuneToTaste(playlist: VibePlaylist, likedArtists: ReadonlySet<string>): VibePlaylist {
  if (playlist.tunedToTaste) return playlist;
  const isLiked = (track: RecommendedTrack) => likedArtists.has(artistKey(track.artist));
  // Every song remembers its place first, so the order can be put back exactly (untuneFromTaste).
  const ranked: RecommendedTrack[] = [...playlist.tracks, ...playlist.reserve].map((track, index) => ({
    ...track,
    tasteRank: index,
  }));
  const tracks = ranked.slice(0, playlist.tracks.length);
  const reserve = ranked.slice(playlist.tracks.length);

  // Swap in backups by liked artists for the lowest-ranked songs by other artists.
  const dropped: RecommendedTrack[] = [];
  const wanted = Math.min(MAX_SWAP_INS, reserve.filter(isLiked).length);
  for (let index = tracks.length - 1; index >= 0 && dropped.length < wanted; index--) {
    if (!isLiked(tracks[index])) dropped.unshift(...tracks.splice(index, 1));
  }
  const swappedIn = reserve.filter(isLiked).slice(0, dropped.length);
  const order = [...tracks, ...swappedIn];

  // Each song by a liked artist, top to bottom, moves up TASTE_LIFT places.
  for (let index = 0; index < order.length; index++) {
    if (!isLiked(order[index])) continue;
    const [song] = order.splice(index, 1);
    order.splice(Math.max(0, index - TASTE_LIFT), 0, song);
  }

  const lifted = (track: RecommendedTrack, place: number) =>
    isLiked(track) && (place < (track.tasteRank ?? 0) || swappedIn.includes(track));
  const tuned = order.map((track, place) => (lifted(track, place) ? { ...track, likedArtistLift: true } : track));
  const moved = tuned.filter((track) => track.likedArtistLift).length;
  if (moved === 0) return playlist;
  return {
    ...playlist,
    tracks: tuned,
    reserve: [...dropped, ...reserve.filter((track) => !swappedIn.includes(track))],
    tunedToTaste: moved,
  };
}

/** A song without the marks tuneToTaste added. */
function withoutTaste(track: RecommendedTrack): RecommendedTrack {
  const copy = { ...track };
  delete copy.tasteRank;
  delete copy.likedArtistLift;
  return copy;
}

/** The playlist back in the order it came in, keeping its length and any songs trashed since. */
export function untuneFromTaste(playlist: VibePlaylist): VibePlaylist {
  if (!playlist.tunedToTaste) return playlist;
  const all = [...playlist.tracks, ...playlist.reserve].sort(
    (a, b) => (a.tasteRank ?? Infinity) - (b.tasteRank ?? Infinity),
  );
  const untuned: VibePlaylist = {
    ...playlist,
    tracks: all.slice(0, playlist.tracks.length).map(withoutTaste),
    reserve: all.slice(playlist.tracks.length).map(withoutTaste),
  };
  delete untuned.tunedToTaste;
  return untuned;
}
