// "Feel" in Tune it and "more upbeat" in Refine it: leaning a playlist toward a
// feeling, using how energetic, happy and danceable each song sounds.
//
// Deezer doesn't say how a song feels, so these come from ReccoBeats
// (https://reccobeats.com), a free service with no key that looks songs up by
// ISRC, the standard song code Deezer gives every track. It found about 9 in 10
// of the songs in real Viber playlists (checked 2026-11-16). Songs it doesn't
// know stay in the playlist; if it can't be reached, the playlist is left as is
// and says so.

import { apiBase } from "./apiBase";
import { NO_DATA_CODE, type DeezerFetch, type DeezerTrack } from "./deezer";

/** Each feeling is one of ReccoBeats' 0–1 measures, high or low. */
export const FEELINGS = ["upbeat", "calm", "happy", "sad", "danceable", "acoustic"] as const;
export type Feeling = (typeof FEELINGS)[number];

export const FEELING_LABELS: Record<Feeling, string> = {
  upbeat: "Upbeat",
  calm: "Calm",
  happy: "Happy",
  sad: "Sad",
  danceable: "Danceable",
  acoustic: "Acoustic",
};

export interface SongFeel {
  /** 0 (quiet, slow) to 1 (loud, fast, intense). */
  energy: number;
  /** 0 (sad, tense) to 1 (happy, cheerful). */
  valence: number;
  /** 0 to 1: how easy it is to dance to. */
  danceability: number;
  /** 0 to 1: how likely it is played on acoustic instruments; missing when ReccoBeats left it out. */
  acousticness?: number;
  /** Beats per minute; missing when ReccoBeats left it out or gave something implausible. */
  tempo?: number;
}

/** How well a song matches a feeling, higher is better; null when that measure is unknown. */
export function feelingScore(feel: SongFeel, feeling: Feeling): number | null {
  switch (feeling) {
    case "upbeat":
      return feel.energy;
    case "calm":
      return 1 - feel.energy;
    case "happy":
      return feel.valence;
    case "sad":
      return 1 - feel.valence;
    case "danceable":
      return feel.danceability;
    case "acoustic":
      return feel.acousticness ?? null;
  }
}

/** Looks up songs by ISRC; returns what it found, keyed by ISRC. Throws when the service can't be reached. */
export type FeelLookup = (isrcs: string[]) => Promise<Map<string, SongFeel>>;

const RECCOBEATS_URL = `${apiBase(process.env.RECCOBEATS_API_URL, "https://api.reccobeats.com")}/v1/audio-features`;
/** ReccoBeats takes at most 40 songs per request. */
const ISRCS_PER_REQUEST = 40;
const REQUEST_TIMEOUT_MS = 8000;
/** Only the best songs are looked up: half of them is still more than a playlist and its backups. */
export const FEELING_LOOKUP_LIMIT = 120;
const MAX_CACHED_SONGS = 20000;
/** A song's feel never changes, so answers are kept (null: ReccoBeats doesn't know the song). */
const feelCache = new Map<string, SongFeel | null>();

/** Empties the cache (for tests). */
export function clearFeelCache() {
  feelCache.clear();
}

const ISRC_PATTERN = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;

function isMeasure(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && value <= 1;
}

/** A believable song tempo; ReccoBeats gives 0 for songs it couldn't find a beat in. */
function isTempo(value: unknown): value is number {
  return typeof value === "number" && value >= 40 && value <= 250;
}

async function fetchFeelBatch(isrcs: string[]): Promise<Map<string, SongFeel>> {
  const response = await fetch(`${RECCOBEATS_URL}?ids=${isrcs.join(",")}`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`ReccoBeats answered ${response.status}`);
  const body = (await response.json()) as { content?: (SongFeel & { isrc?: string })[] };
  const found = new Map<string, SongFeel>();
  // One ISRC can match hundreds of copies of a song (re-releases), all measured
  // alike, so the first copy of each stands for all of them.
  for (const row of body.content ?? []) {
    if (!row.isrc || found.has(row.isrc)) continue;
    const { energy, valence, danceability, acousticness, tempo } = row;
    if ([energy, valence, danceability].every(isMeasure)) {
      found.set(row.isrc, {
        energy,
        valence,
        danceability,
        ...(isMeasure(acousticness) ? { acousticness } : {}),
        ...(isTempo(tempo) ? { tempo } : {}),
      });
    }
  }
  return found;
}

/** The real lookup: cached, in batches of 40, all at once. */
export const reccoBeatsLookup: FeelLookup = async (isrcs) => {
  const wanted = [...new Set(isrcs.filter((isrc) => ISRC_PATTERN.test(isrc)))];
  const missing = wanted.filter((isrc) => !feelCache.has(isrc));
  const batches: string[][] = [];
  for (let start = 0; start < missing.length; start += ISRCS_PER_REQUEST) {
    batches.push(missing.slice(start, start + ISRCS_PER_REQUEST));
  }
  const answers = await Promise.all(batches.map(fetchFeelBatch));
  if (feelCache.size + missing.length > MAX_CACHED_SONGS) feelCache.clear();
  batches.forEach((batch, index) => {
    for (const isrc of batch) feelCache.set(isrc, answers[index].get(isrc) ?? null);
  });
  const result = new Map<string, SongFeel>();
  for (const isrc of wanted) {
    const feel = feelCache.get(isrc);
    if (feel) result.set(isrc, feel);
  }
  return result;
};

export interface FeelingResult<T> {
  songs: T[];
  /** False when the feelings couldn't be looked up, so the songs weren't changed. */
  checked: boolean;
  /** What was found, keyed by ISRC, so the playlist can also tell near-identical songs apart (see diversify). */
  feels?: Map<string, SongFeel>;
}

/**
 * Keeps the songs (already in ranked order) that lean toward the feeling: of
 * the best FEELING_LOOKUP_LIMIT, the half that scores higher for it, plus any
 * the service doesn't know, all still in ranked order. Like Popularity, it's a
 * split rather than a re-sort, so the best fits for the vibe still lead.
 */
export async function applyFeeling<T extends { track: { isrc?: string } }>(
  ranked: T[],
  feeling: Feeling | null,
  lookup: FeelLookup,
): Promise<FeelingResult<T>> {
  if (feeling === null || ranked.length < 2) return { songs: ranked, checked: true };
  const considered = ranked.slice(0, FEELING_LOOKUP_LIMIT);
  let feels: Map<string, SongFeel>;
  try {
    feels = await lookup(considered.flatMap(({ track }) => (track.isrc ? [track.isrc] : [])));
  } catch (error) {
    console.error("Feeling lookup failed:", error instanceof Error ? error.message : error);
    return { songs: ranked, checked: false };
  }
  const scoreOf = ({ track }: T) => {
    const feel = track.isrc ? feels.get(track.isrc) : undefined;
    return feel ? feelingScore(feel, feeling) : null;
  };
  const scores = considered.map(scoreOf).filter((score): score is number => score !== null);
  // Nothing known, or a single song, gives nothing to split, so the playlist can't lean that way:
  // say it couldn't check rather than claim the feeling.
  if (scores.length < 2) return { songs: ranked, checked: false };
  const sorted = [...scores].sort((a, b) => a - b);
  const middle = sorted[Math.floor(sorted.length / 2)];
  return {
    songs: considered.filter((song) => {
      const score = scoreOf(song);
      return score === null || score >= middle;
    }),
    checked: true,
    feels,
  };
}

/** How many of the best songs get a missing ISRC looked up: the playlist and some to spare. */
export const ISRC_LOOKUP_LIMIT = 30;
const ISRC_LOOKUPS_AT_ONCE = 6;
/** A song's ISRC never changes, so each is looked up once (null: Deezer has none for it). */
const isrcCache = new Map<number, Promise<string | null>>();

/** Empties the ISRC cache (for tests). */
export function clearIsrcCache() {
  isrcCache.clear();
}

function lookUpIsrc(deezer: DeezerFetch, songId: number): Promise<string | null> {
  const cached = isrcCache.get(songId);
  if (cached) return cached;
  if (isrcCache.size >= MAX_CACHED_SONGS) isrcCache.clear();
  const lookup = (async () => {
    try {
      const song = (await deezer(`/track/${songId}`)) as { isrc?: string; error?: { code?: number } };
      // Only "Deezer has no such song" is an answer to keep; a busy Deezer (its quota error) is not.
      if (song.error && song.error.code !== NO_DATA_CODE) throw new Error("Deezer couldn't answer");
      return !song.error && song.isrc ? song.isrc : null;
    } catch {
      isrcCache.delete(songId); // A failed request can try again next time.
      return null;
    }
  })();
  isrcCache.set(songId, lookup);
  return lookup;
}

/**
 * How long finding songs' ISRCs may take in all before the rest count as unknown. Deezer answers
 * six lookups in about half a second, so 60 songs normally take about 5 seconds; a struggling
 * Deezer (each lookup near its 8-second timeout) would otherwise hold Feel or "make it build" up
 * for a minute or more. Lookups still running carry on and are remembered for next time.
 */
export const ISRC_LOOKUP_BUDGET_MS = 6000;

/** Each song's ISRC (null: unknown, or not found within `budgetMs`), a few songs at a time. */
async function lookUpIsrcs(deezer: DeezerFetch, songIds: number[], budgetMs: number): Promise<(string | null)[]> {
  const found: (string | null)[] = songIds.map(() => null);
  const deadline = Date.now() + budgetMs;
  for (let start = 0; start < songIds.length; start += ISRC_LOOKUPS_AT_ONCE) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    const batch = songIds.slice(start, start + ISRC_LOOKUPS_AT_ONCE);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const outOfTime = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), left);
    });
    const answers = await Promise.race([Promise.all(batch.map((id) => lookUpIsrc(deezer, id))), outOfTime]);
    clearTimeout(timer);
    if (!answers) break;
    answers.forEach((isrc, index) => {
      found[start + index] = isrc;
    });
  }
  return found;
}

/**
 * Fills in the ISRC (the code feelings are looked up by) for the best `limit` songs that lack
 * one. Deezer's artist radio and genre charts leave it out, so Songs, Artists and Genres need
 * one lookup per song; listener playlists include it, so mood playlists cost nothing.
 */
export async function fillMissingIsrcs<T extends { track: DeezerTrack }>(
  ranked: T[],
  deezer: DeezerFetch,
  limit = ISRC_LOOKUP_LIMIT,
  budgetMs = ISRC_LOOKUP_BUDGET_MS,
): Promise<T[]> {
  const filled = [...ranked];
  const missing = ranked.slice(0, limit).flatMap((entry, index) => (entry.track.isrc ? [] : [index]));
  const isrcs = await lookUpIsrcs(
    deezer,
    missing.map((index) => ranked[index].track.id),
    budgetMs,
  );
  missing.forEach((index, position) => {
    const isrc = isrcs[position];
    if (isrc) filled[index] = { ...ranked[index], track: { ...ranked[index].track, isrc } };
  });
  return filled;
}

/** How many songs one energy request may ask about (a playlist after a few "Add 10 more"). */
export const ENERGY_LOOKUP_LIMIT = 60;

/** True for a well-formed ISRC, such as "USABC2600001". */
export function isIsrc(text: string): boolean {
  return ISRC_PATTERN.test(text);
}

/**
 * How each song sounds (energy, valence, tempo… from ReccoBeats), by Deezer song id, for a
 * playlist's energy shape, ordering it ("make it build") or matching a tempo ("160 bpm"). `known` gives ISRCs the playlist
 * already carries, so only the others are looked up on Deezer. Songs whose code Deezer or
 * ReccoBeats doesn't know are left out. Throws if ReccoBeats can't be reached, so the caller can
 * say so instead of claiming an order.
 */
export async function soundsFor(
  songIds: number[],
  deezer: DeezerFetch,
  lookup: FeelLookup = reccoBeatsLookup,
  {
    known = new Map<number, string>(),
    budgetMs = ISRC_LOOKUP_BUDGET_MS,
  }: { known?: Map<number, string>; budgetMs?: number } = {},
): Promise<Map<number, SongFeel>> {
  const ids = [...new Set(songIds)].slice(0, ENERGY_LOOKUP_LIMIT);
  const isrcs = new Map<number, string>();
  for (const id of ids) {
    const isrc = known.get(id);
    if (isrc && isIsrc(isrc)) isrcs.set(id, isrc);
  }
  const unknown = ids.filter((id) => !isrcs.has(id));
  const found = await lookUpIsrcs(deezer, unknown, budgetMs);
  unknown.forEach((id, index) => {
    const isrc = found[index];
    if (isrc) isrcs.set(id, isrc);
  });
  const feels = await lookup([...isrcs.values()]);
  const sounds = new Map<number, SongFeel>();
  for (const [id, isrc] of isrcs) {
    const feel = feels.get(isrc);
    if (feel) sounds.set(id, feel);
  }
  return sounds;
}

/**
 * A playlist page's title with its feeling note swapped ("… playlist (Calm) · Viber"), for
 * when the feeling changes after the page loaded. Titles without " · Viber" are left alone.
 */
export function titleWithFeeling(title: string, feeling: Feeling | null): string {
  const suffix = " · Viber";
  if (!title.endsWith(suffix)) return title;
  let name = title.slice(0, -suffix.length);
  const old = Object.values(FEELING_LABELS).find((label) => name.endsWith(` (${label})`));
  if (old) name = name.slice(0, -` (${old})`.length);
  return `${name}${feeling ? ` (${FEELING_LABELS[feeling]})` : ""}${suffix}`;
}
