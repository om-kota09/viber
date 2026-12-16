// Pins through a remade playlist: when Tune it or Refine it remakes the playlist on screen, songs
// pinned before stay pinned if the new playlist still has them, on screen or in its reserve.

import type { RecommendedTrack, VibePlaylist } from "./recommend";

export interface KeptPins {
  playlist: VibePlaylist;
  /** The pinned songs the new playlist still has, now all on screen. */
  kept: ReadonlySet<number>;
}

/**
 * Keeps the pins whose songs are in `playlist`. Pinned songs found only in the reserve take the
 * places of the lowest-ranked unpinned songs on screen, which go to the front of the reserve, so
 * the playlist keeps its length and every other song keeps its rank.
 */
export function keepPins(playlist: VibePlaylist, pinned: ReadonlySet<number>): KeptPins {
  const kept = new Set([...playlist.tracks, ...playlist.reserve].map((track) => track.id).filter((id) => pinned.has(id)));
  const toShow = playlist.reserve.filter((track) => kept.has(track.id));
  if (toShow.length === 0) return { playlist, kept };

  const tracks = [...playlist.tracks];
  const movedOut: RecommendedTrack[] = [];
  let filled = 0;
  for (let index = tracks.length - 1; index >= 0 && filled < toShow.length; index -= 1) {
    if (kept.has(tracks[index].id)) continue;
    movedOut.unshift(tracks[index]);
    tracks[index] = toShow[toShow.length - 1 - filled];
    filled += 1;
  }
  // More pins than unpinned places (a short playlist): the rest go on the end.
  tracks.push(...toShow.slice(0, toShow.length - filled));
  const reserve = [...movedOut, ...playlist.reserve.filter((track) => !kept.has(track.id))];
  return { playlist: { ...playlist, tracks, reserve }, kept };
}

/** "Kept 2 of your 3 pins; 1 no longer fits your settings." */
export function keptPinsMessage(keptCount: number, pinnedCount: number): string {
  if (keptCount === pinnedCount) return pinnedCount === 1 ? "Kept your pin." : `Kept all ${pinnedCount} of your pins.`;
  const gone = pinnedCount - keptCount;
  const noLonger = `${gone} no longer ${gone === 1 ? "fits" : "fit"} your settings.`;
  if (keptCount === 0) {
    return pinnedCount === 1
      ? "Your pinned song no longer fits your settings."
      : `None of your ${pinnedCount} pins fit your settings now.`;
  }
  return `Kept ${keptCount} of your ${pinnedCount} pins; ${noLonger}`;
}
