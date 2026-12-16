// Which sources each song of a vibe or genre playlist turned up in, as the row's count line
// ("in 5 of 15 listener playlists") and "Why these songs?"'s grid show it. Display only: the
// fit score comes from recommend.ts and none of this changes it.

import type { EvidenceSource, RecommendedTrack, VibePlaylist } from "./recommend";

/** Whether the song whose bits these are is in the source at `index` of evidenceSources. */
export function inSource(bits: number, index: number): boolean {
  return (bits & (1 << index)) !== 0;
}

/** The count line and dot strip for one song. */
export interface SongEvidence {
  /** "in 5 of 15 listener playlists", with "· on the chart" for a genre's chart songs. */
  text: string;
  /** How many sources it is in, and how many there are, for the dot strip. */
  filled: number;
  total: number;
  /** How many listener playlists (not the chart) it is in, for Found in's "+N more". */
  listenerHits: number;
}

/** A song's evidence, or null when the playlist has none to show (songs and artists playlists). */
export function songEvidence(
  track: Pick<RecommendedTrack, "sourceBits">,
  sources: readonly EvidenceSource[] | undefined,
): SongEvidence | null {
  if (!sources?.length || track.sourceBits === undefined) return null;
  const bits = track.sourceBits;
  const listenerTotal = sources.filter((source) => !source.chart).length;
  const listenerHits = sources.filter((source, index) => !source.chart && inSource(bits, index)).length;
  const onChart = sources.some((source, index) => source.chart && inSource(bits, index));
  const parts = [
    ...(listenerTotal > 0 && (listenerHits > 0 || !onChart)
      ? [`in ${listenerHits} of ${listenerTotal} listener ${listenerTotal === 1 ? "playlist" : "playlists"}`]
      : []),
    ...(onChart ? ["on the chart"] : []),
  ];
  return {
    text: parts.join(" · "),
    filled: sources.filter((_, index) => inSource(bits, index)).length,
    total: sources.length,
    listenerHits,
  };
}

/** Whether "Why these songs?" can show the grid: a vibe or genre playlist with songs. */
export function hasEvidenceGrid(playlist: Pick<VibePlaylist, "evidenceSources" | "tracks">): boolean {
  return Boolean(playlist.evidenceSources?.length) && playlist.tracks.length > 0;
}
