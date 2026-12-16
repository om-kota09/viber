// "Why these songs?": a plain-words account of how a playlist was made, using only what the
// playlist itself records, so it never claims a step that didn't happen.

import { FEELING_LABELS } from "./feelings";
import type { RecommendedTrack, VibePlaylist } from "./recommend";

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "a, b and c". */
function joinAnd(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function fitMix(tracks: RecommendedTrack[]): string {
  const strong = tracks.filter((track) => track.fitLabel === "Strong fit").length;
  const good = tracks.filter((track) => track.fitLabel === "Good fit").length;
  const exploratory = tracks.length - strong - good;
  const parts = [
    ...(strong ? [count(strong, "strong fit", "strong fits")] : []),
    ...(good ? [count(good, "good fit", "good fits")] : []),
    ...(exploratory ? [count(exploratory, "exploratory pick", "exploratory picks")] : []),
  ];
  const why = exploratory ? " Exploratory picks have less evidence behind them and add variety." : "";
  return `That gives ${joinAnd(parts)}.${why}`;
}

/** The most shared song, when one turned up in more than one source. */
function mostShared(tracks: RecommendedTrack[]): string | null {
  const top = tracks.reduce<RecommendedTrack | null>(
    (best, track) => (!best || track.playlistHits > best.playlistHits ? track : best),
    null,
  );
  if (!top || top.playlistHits < 2) return null;
  return `The most shared, “${top.title}” by ${top.artist}, turned up in ${top.playlistHits} of them.`;
}

function order(tracks: RecommendedTrack[], playlist: VibePlaylist, changedHere: boolean): string {
  const inFitOrder = tracks.every((track, index) => index === 0 || track.fitScore <= tracks[index - 1].fitScore);
  if (inFitOrder) return "They're listed best fit first.";
  if (playlist.tunedToTaste) return "They're not strictly best fit first, because songs by artists you liked moved up, or you reordered them.";
  if (changedHere) return "They're not best fit first any more: the order changed since (a reorder, “make it build”, or a swap).";
  // The server's own order also weighs listeners' votes, a mix of artists and Tune it settings.
  return "They're not strictly best fit first: listeners' votes, a mix of artists and your Tune it settings also shape the order.";
}

/**
 * One sentence per step that shaped this playlist, in the order they happened. `changedHere`:
 * songs were swapped, added or reordered on the page since the playlist was made.
 */
export function whyTheseSongs(playlist: VibePlaylist, { changedHere = false }: { changedHere?: boolean } = {}): string[] {
  const { tracks } = playlist;
  const lines: string[] = [];
  if (playlist.searchedInstead) {
    lines.push(`Nothing was found for “${playlist.vibe}”, so Viber looked for “${playlist.searchedInstead}” instead.`);
  }
  lines.push(
    `Viber looked through ${playlist.basedOn}. A song's fit score goes up with every one of those it turns up in.`,
  );
  const shared = mostShared(tracks);
  if (shared) lines.push(shared);
  if (tracks.length > 0) lines.push(fitMix(tracks));
  if (playlist.tuned) lines.push("Your Tune it settings narrowed what could be picked.");
  if (playlist.feeling) {
    lines.push(
      `Feel: ${FEELING_LABELS[playlist.feeling]} kept the half of the best songs that sound most that way, measured by ReccoBeats.`,
    );
  } else if (playlist.feelingUnchecked) {
    lines.push("The feeling you picked couldn't be checked, so it didn't change the songs.");
  }
  if (playlist.leftOutDisliked) {
    lines.push(`${count(playlist.leftOutDisliked, "song", "songs")} you disliked or trashed before were left out.`);
  }
  if (playlist.tunedToTaste) {
    lines.push(`${count(playlist.tunedToTaste, "song", "songs")} moved up because you liked their artists.`);
  }
  if (tracks.length > 1) lines.push(order(tracks, playlist, changedHere));
  return lines;
}
