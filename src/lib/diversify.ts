// Keeps a playlist from filling up with near-copies of one song.
//
// Ranking by fit alone can put three moody piano ballads from one album side by
// side, because the same listeners filed them all under the vibe. This picks the
// playlist one song at a time instead, the way search engines vary their results
// (maximal marginal relevance, or MMR): each turn takes the song with the best
//
//   DIVERSITY_LAMBDA × fit − (1 − DIVERSITY_LAMBDA) × how alike it is to the closest song already picked
//
// so a strong fit still wins, but a slightly weaker song that sounds different can
// beat a near-duplicate of one already in. Only the order and choice of songs
// change; each song's fit score stays the evidence it had.

import type { SongFeel } from "./feelings";

/**
 * How much fit counts against variety, from 0 (only variety) to 1 (only fit, the plain ranking).
 * Fit stays the main thing: at 0.75 a song has to be clearly more alike to lose its place, and
 * a gap in fit of more than a third of the scale can never be overturned by variety. Chosen on
 * principle, not tuned against the evaluation.
 */
export const DIVERSITY_LAMBDA = 0.75;

/** Two songs by the same artist count as this alike, even if they sound different. */
const SAME_ARTIST_SIMILARITY = 0.9;
/** How alike two songs are when we know nothing about how they sound: halfway, neither close nor far. */
const UNKNOWN_SOUND_SIMILARITY = 0.5;
/** Tempos this many beats per minute apart count as completely different. */
const TEMPO_SPAN_BPM = 100;
/** Release years this far apart count as completely different. */
const YEAR_SPAN = 30;
/** How sound counts against release year when both are known: sound says more about how a song feels. */
const FEEL_WEIGHT = 2;
const YEAR_WEIGHT = 1;

/** What we know about a song to tell whether two are alike. */
export interface SongTraits {
  artist: string;
  album: string;
  albumId?: number;
  /** How it sounds, from ReccoBeats, when it was looked up. */
  feel?: SongFeel;
  /** Its album's release year, when it was looked up. */
  year?: number | null;
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** 0 to 1: how close two songs sound, from the measures both have; root mean square of the gaps. */
function feelSimilarity(a: SongFeel, b: SongFeel): number {
  const gaps = [a.energy - b.energy, a.valence - b.valence, a.danceability - b.danceability];
  if (a.acousticness !== undefined && b.acousticness !== undefined) gaps.push(a.acousticness - b.acousticness);
  if (a.tempo !== undefined && b.tempo !== undefined) {
    gaps.push(Math.min(Math.abs(a.tempo - b.tempo) / TEMPO_SPAN_BPM, 1));
  }
  const meanSquare = gaps.reduce((sum, gap) => sum + gap * gap, 0) / gaps.length;
  return 1 - Math.sqrt(meanSquare);
}

/** 0 to 1: how close two songs are in sound and age, from what we know of both. */
function soundSimilarity(a: SongTraits, b: SongTraits): number {
  let total = 0;
  let weight = 0;
  if (a.feel && b.feel) {
    total += FEEL_WEIGHT * feelSimilarity(a.feel, b.feel);
    weight += FEEL_WEIGHT;
  }
  if (a.year && b.year) {
    total += YEAR_WEIGHT * (1 - Math.min(Math.abs(a.year - b.year) / YEAR_SPAN, 1));
    weight += YEAR_WEIGHT;
  }
  return weight === 0 ? UNKNOWN_SOUND_SIMILARITY : total / weight;
}

/**
 * How alike two songs are, from 0 (nothing in common) to 1 (same album). Same artist counts as
 * very alike; otherwise it goes by how they sound (energy, mood, danceability, acoustic, tempo)
 * and when they came out, whichever of those both songs have.
 */
export function songSimilarity(a: SongTraits, b: SongTraits): number {
  const sameArtist = sameName(a.artist, b.artist);
  const sameAlbum =
    a.albumId !== undefined && b.albumId !== undefined ? a.albumId === b.albumId : sameArtist && sameName(a.album, b.album);
  if (sameAlbum) return 1;
  const sound = soundSimilarity(a, b);
  return sameArtist ? Math.max(SAME_ARTIST_SIMILARITY, sound) : sound;
}

/**
 * Reorders `ranked` (best fit first) so its first `count` songs are picked by MMR (see the top of
 * this file); the rest follow in their original order, as the next-best backups. `relevance` should
 * run from 0 to 1 like `similarity`, so the two are weighed on the same scale. Ties go to the
 * song ranked higher, so `lambda` 1 gives back the plain ranking.
 */
export function diversify<T>(
  ranked: T[],
  count: number,
  relevance: (item: T) => number,
  similarity: (a: T, b: T) => number,
  lambda: number = DIVERSITY_LAMBDA,
): T[] {
  const left = ranked.map((item) => ({ item, relevance: relevance(item), closest: 0 }));
  const picked: T[] = [];
  while (picked.length < count && left.length > 0) {
    let best = 0;
    let bestValue = -Infinity;
    for (const [index, song] of left.entries()) {
      const value = lambda * song.relevance - (1 - lambda) * song.closest;
      if (value > bestValue) {
        best = index;
        bestValue = value;
      }
    }
    const [chosen] = left.splice(best, 1);
    picked.push(chosen.item);
    // Each song remembers how alike it is to the closest song picked so far.
    for (const song of left) song.closest = Math.max(song.closest, similarity(song.item, chosen.item));
  }
  return [...picked, ...left.map(({ item }) => item)];
}
