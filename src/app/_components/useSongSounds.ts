"use client";

import { useEffect, useState } from "react";
import { ENERGY_LOOKUP_LIMIT } from "@/lib/feelings";

/** How a song sounds, from /api/energy. */
export interface SongSound {
  /** 0 (quiet, slow) to 1 (loud, fast, intense). */
  energy: number;
  /** 0 (sad, tense) to 1 (happy, cheerful), when known. */
  valence?: number;
  /** Beats per minute, when known. */
  tempo?: number;
}

/** A song's sound, or "unmeasured" when the server had no measurement for it. */
export type SoundAnswer = SongSound | "unmeasured";

/** What a song needs for a lookup: its Deezer id, and its ISRC when the playlist carries one. */
export interface MeasurableSong {
  id: number;
  isrc?: string;
}

/** Why songs couldn't be measured, in words to show. */
export class SoundsUnavailable extends Error {}

const SERVER_PROBLEM = "Couldn't check how these songs sound right now. Try again in a minute.";
const NO_CONNECTION = "Couldn't reach Viber. Check your connection and try again.";
const MAX_REMEMBERED = 5000;

// A song's sound never changes, so this tab keeps every answer: the energy shape, "make it build"
// and "160 bpm" all read from here, and a song is asked about once. Failures aren't kept.
const remembered = new Map<number, SoundAnswer>();
// Answers on their way, so two asking for the same song share one request.
const asking = new Map<number, Promise<SoundAnswer>>();

/** Forgets every answer (for tests). */
export function clearSongSounds() {
  remembered.clear();
  asking.clear();
}

/** True when every one of these songs has been answered already, so measuring them asks nothing. */
export function allMeasured(songs: MeasurableSong[]): boolean {
  return songs.every((song) => remembered.has(song.id));
}

function numbers(values: unknown): Map<number, number> {
  return new Map(Object.entries((values as Record<string, number>) ?? {}).map(([id, value]) => [Number(id), Number(value)]));
}

/** One request for up to ENERGY_LOOKUP_LIMIT songs. */
async function askServer(batch: MeasurableSong[]): Promise<Map<number, SoundAnswer>> {
  const ids = batch.map((song) => song.id).join(",");
  // Codes the playlist already has spare the server a Deezer lookup per song.
  const isrcs = batch.some((song) => song.isrc) ? `&isrcs=${batch.map((song) => song.isrc ?? "").join(",")}` : "";
  let response: Response;
  try {
    response = await fetch(`/api/energy?ids=${ids}${isrcs}`);
  } catch {
    throw new SoundsUnavailable(NO_CONNECTION);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new SoundsUnavailable(typeof body.error === "string" ? body.error : SERVER_PROBLEM);
  const energies = numbers(body.energies);
  const valences = numbers(body.valences);
  const tempos = numbers(body.tempos);
  return new Map(
    batch.map((song): [number, SoundAnswer] => {
      const energy = energies.get(song.id);
      if (energy === undefined) return [song.id, "unmeasured"];
      const valence = valences.get(song.id);
      const tempo = tempos.get(song.id);
      return [song.id, { energy, ...(valence === undefined ? {} : { valence }), ...(tempo ? { tempo } : {}) }];
    }),
  );
}

/**
 * How each song sounds, by id: from this tab's answers, from requests already on their way, and
 * new requests (ENERGY_LOOKUP_LIMIT songs each) for the rest. Throws SoundsUnavailable when the
 * server or the connection fails.
 */
export async function measureSongs(songs: MeasurableSong[]): Promise<Map<number, SoundAnswer>> {
  const unique = [...new Map(songs.map((song) => [song.id, song])).values()];
  const unanswered = (song: MeasurableSong) => !remembered.has(song.id) && !asking.has(song.id);
  // Forgetting comes first, so songs it forgets are asked about again rather than left unanswered.
  if (remembered.size + unique.filter(unanswered).length > MAX_REMEMBERED) remembered.clear();
  const missing = unique.filter(unanswered);
  for (let start = 0; start < missing.length; start += ENERGY_LOOKUP_LIMIT) {
    const batch = missing.slice(start, start + ENERGY_LOOKUP_LIMIT);
    const request = askServer(batch)
      .then((answers) => {
        for (const [id, answer] of answers) remembered.set(id, answer);
        return answers;
      })
      .finally(() => {
        for (const song of batch) asking.delete(song.id);
      });
    for (const song of batch) asking.set(song.id, request.then((answers) => answers.get(song.id) ?? "unmeasured"));
  }
  const answers = await Promise.all(unique.map((song) => remembered.get(song.id) ?? asking.get(song.id)!));
  return new Map(unique.map((song, index) => [song.id, answers[index]]));
}

export type SongSounds =
  | { status: "loading" }
  | { status: "done"; sounds: ReadonlyMap<number, SoundAnswer> }
  | { status: "error" };

/**
 * Measures these songs after they're on screen (never holding them up), and answers again when
 * they change: from this tab's answers where it can, asking only about new songs. An answer for
 * songs no longer shown is dropped.
 */
export function useSongSounds(songs: MeasurableSong[]): SongSounds {
  // Keyed by the songs and their order, so a re-render with the same songs asks nothing.
  const key = songs.map((song) => `${song.id}:${song.isrc ?? ""}`).join(",");
  const [result, setResult] = useState<{ key: string; sounds: SongSounds }>({ key: "", sounds: { status: "loading" } });
  useEffect(() => {
    if (!key) return;
    let current = true;
    const wanted = key.split(",").map((entry) => {
      const [id, isrc] = entry.split(":");
      return { id: Number(id), ...(isrc ? { isrc } : {}) };
    });
    measureSongs(wanted).then(
      (sounds) => current && setResult({ key, sounds: { status: "done", sounds } }),
      () => current && setResult({ key, sounds: { status: "error" } }),
    );
    return () => {
      current = false;
    };
  }, [key]);
  if (result.key === key) return result.sounds;
  // Songs already answered (the same ones reordered, or after a remake) show at once, without a
  // moment of "Measuring…"; otherwise they're loading, and the last songs' answer doesn't count.
  if (key && allMeasured(songs)) {
    return { status: "done", sounds: new Map(songs.map((song) => [song.id, remembered.get(song.id)!])) };
  }
  return { status: "loading" };
}
