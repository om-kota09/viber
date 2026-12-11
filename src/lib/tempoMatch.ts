// "160 bpm" or "for running" in Refine it: keeping the songs whose beat matches a pace and
// swapping the rest for next-best songs that do, using each song's tempo from ReccoBeats.

import type { RecommendedTrack, VibePlaylist } from "./recommend";

/** What a bare "for running" means: the low end of a typical running cadence. */
export const RUNNING_BPM = 160;
/** How far from the target (or half or double it) a song's tempo may be and still match. */
export const BPM_TOLERANCE = 8;
const MIN_BPM = 60;
const MAX_BPM = 200;

/** The tempo "160 bpm", "running at 170", "tempo 120" or "for running" asks for, or null. */
export function parseTempo(text: string): number | null {
  const said = text
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .replace(/\b(please|pls|songs?|music|the|a|an|only|just|keep it|make it|around|about|roughly|like|~)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^(for )?(running|a run|runs|my run)$/.test(said)) return RUNNING_BPM;
  const match =
    said.match(/^(?:(?:for )?(?:running|run|jogging|jog|cycling|spinning|workout)(?: at)? )?(\d{2,3}) ?(?:bpm|beats per minute|beats a minute)$/) ??
    said.match(/^(?:for )?(?:running|run|jogging|jog|cycling|spinning)(?: at)? (\d{2,3})$/) ??
    said.match(/^(?:tempo|bpm|pace) (?:of )?(\d{2,3})$/) ??
    said.match(/^(\d{2,3}) ?(?:bpm|beats per minute) (?:for )?(?:running|run|jogging|jog|cycling|spinning)$/);
  if (!match) return null;
  const bpm = Number(match[1]);
  return bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : null;
}

/** Whether a song at `tempo` keeps step with `target`, counting half and double time. */
export function matchesTempo(tempo: number, target: number): boolean {
  return [tempo, tempo * 2, tempo / 2].some((felt) => Math.abs(felt - target) <= BPM_TOLERANCE);
}

export interface TempoMatch {
  playlist: VibePlaylist;
  /** Songs taken out because their tempo didn't match (or isn't known). */
  swappedOut: RecommendedTrack[];
  /** Songs left in that don't match, because no more matching songs were left. */
  stillOff: number;
}

/**
 * Keeps every song known to match `target` (and every pinned one) in its place, and swaps each
 * of the rest for the next matching song from the reserve. Songs whose tempo isn't known count
 * as not matching, since they could break the pace. When matching songs run out, the rest stay.
 */
export function matchTempo(
  playlist: VibePlaylist,
  tempos: ReadonlyMap<number, number>,
  target: number,
  pinned: ReadonlySet<number> = new Set(),
): TempoMatch {
  const fits = (track: RecommendedTrack) => {
    const tempo = tempos.get(track.id);
    return tempo !== undefined && matchesTempo(tempo, target);
  };
  const spares = playlist.reserve.filter(fits);
  const used = new Set<number>();
  const swappedOut: RecommendedTrack[] = [];
  let stillOff = 0;
  const tracks = playlist.tracks.map((track) => {
    if (pinned.has(track.id) || fits(track)) return track;
    const spare = spares.find((candidate) => !used.has(candidate.id));
    if (!spare) {
      stillOff += 1;
      return track;
    }
    used.add(spare.id);
    swappedOut.push(track);
    return spare;
  });
  if (swappedOut.length === 0) return { playlist, swappedOut, stillOff };
  const reserve = [...playlist.reserve.filter((track) => !used.has(track.id)), ...swappedOut];
  return { playlist: { ...playlist, tracks, reserve }, swappedOut, stillOff };
}
