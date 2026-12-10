// "New picks": swaps every song you haven't pinned for the next-best ones, keeping pinned songs
// in their places.

import type { RecommendedTrack, VibePlaylist } from "./recommend";

export interface NewPicks {
  playlist: VibePlaylist;
  /** The songs taken out, in playlist order. */
  swappedOut: RecommendedTrack[];
}

/**
 * Fills each unpinned spot, from the top, with the next song in the reserve. Songs taken out go to
 * the end of the reserve, so pressing again keeps finding songs and eventually comes back round to
 * them. When the reserve runs short, the lower unpinned spots keep their songs.
 */
export function newPicks(playlist: VibePlaylist, pinned: ReadonlySet<number>): NewPicks {
  const reserve = [...playlist.reserve];
  const swappedOut: RecommendedTrack[] = [];
  const tracks = playlist.tracks.map((track) => {
    if (pinned.has(track.id) || reserve.length === 0) return track;
    swappedOut.push(track);
    return reserve.shift()!;
  });
  if (swappedOut.length === 0) return { playlist, swappedOut };
  return { playlist: { ...playlist, tracks, reserve: [...reserve, ...swappedOut] }, swappedOut };
}
