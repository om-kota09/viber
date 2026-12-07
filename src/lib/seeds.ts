// Builds a playlist from songs or artists someone already loves.
//
// Deezer can't compare two songs directly, but it knows what listeners play:
// each artist has a radio of songs their listeners also play, and a list of
// related artists. A candidate song counts once for each picked artist whose
// radio has it, and again when it is by that artist or a related one (closer
// related artists count more). Songs that several picks point to rise to the top.
//
// With a vibe added ("like these, but make it summer"), listener playlists for
// that vibe count too: songs that fit both come first, and vibe songs by artists
// the picks' listeners play join even if no radio had that exact song.

import { deezerList, NO_DATA_CODE, type DeezerFetch, type DeezerTrack } from "./deezer";
import {
  evidenceOrShorter,
  pickTracks,
  songKey,
  type BuildOptions,
  type Candidate,
  type PlaylistEvidence,
  type VibePlaylist,
} from "./recommend";

export const MAX_SEEDS = 5;
const RADIO_LENGTH = 100;
const RELATED_ARTIST_COUNT = 20;
/** How much the least related of the RELATED_ARTIST_COUNT artists counts; the closest counts 1. */
const LEAST_RELATED_WEIGHT = 0.5;

/** Reads "1,2,3" into ids; returns null when it isn't 1 to MAX_SEEDS positive whole numbers. */
export function parseIdList(text: string): number[] | null {
  const parts = text.split(",").map((part) => part.trim());
  if (parts.length === 0 || parts.length > MAX_SEEDS) return null;
  const ids = parts.map(Number);
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) return null;
  return [...new Set(ids)];
}

interface ArtistListeners {
  artistId: number;
  name: string;
  radio: DeezerTrack[];
  /** Related artist names (lowercase), closest first, mapped to how much each counts. */
  related: Map<string, number>;
}

/** Thrown when none of the picked songs or artists is on Deezer any more (say, in an old shared link). */
export class PicksNotFoundError extends Error {}

type Lookup<T> = { found: T } | "missing" | "failed";

/** Looks up one pick, telling apart one Deezer doesn't have from a lookup that failed. */
async function lookUp<T>(deezer: DeezerFetch, path: string, usable: (body: unknown) => T | null): Promise<Lookup<T>> {
  try {
    const body = (await deezer(path)) as { error?: { code?: number } } | null;
    if (body?.error) return body.error.code === NO_DATA_CODE ? "missing" : "failed";
    const value = usable(body);
    return value === null ? "missing" : { found: value };
  } catch {
    return "failed";
  }
}

/**
 * The picks that were found. A pick that can't be found is left out, but when none can, that's
 * either a link to songs Deezer no longer has or Deezer failing, so say which instead of making
 * an empty playlist.
 */
function foundPicks<T>(lookups: Lookup<T>[], missingMessage: string): T[] {
  const found = lookups.flatMap((lookup) => (typeof lookup === "object" ? [lookup.found] : []));
  if (found.length > 0) return found;
  if (lookups.includes("failed")) throw new Error("Couldn't look up any of the picks");
  throw new PicksNotFoundError(missingMessage);
}

/**
 * What one pick's listeners play, or null when its radio couldn't be loaded: every song in the
 * playlist comes from a radio, so without one the pick adds nothing and is left out.
 */
async function loadListeners(deezer: DeezerFetch, artistId: number, name: string): Promise<ArtistListeners | null> {
  const [radio, related] = await Promise.all([
    deezerList<DeezerTrack>(deezer, `/artist/${artistId}/radio?limit=${RADIO_LENGTH}`).catch(() => null),
    // The related artists only weigh songs, so losing them still leaves the pick in.
    deezerList<{ name: string }>(deezer, `/artist/${artistId}/related?limit=${RELATED_ARTIST_COUNT}`).catch(
      () => [],
    ),
  ]);
  if (!radio) return null;
  const step = (1 - LEAST_RELATED_WEIGHT) / Math.max(1, RELATED_ARTIST_COUNT - 1);
  return {
    artistId,
    name,
    radio,
    related: new Map(related.map((artist, index) => [artist.name.toLowerCase(), 1 - step * index])),
  };
}

function listJoin(names: string[]): string {
  return names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function reasonFor(fansOf: string[], closeTo: string[], artist: string, vibeHits = 0, vibe = ""): string {
  const parts: string[] = [];
  if (vibeHits > 0) {
    parts.push(vibeHits === 1 ? `one listener filed it under “${vibe}”` : `${vibeHits} listeners filed it under “${vibe}”`);
  }
  if (fansOf.length > 0) parts.push(`${listJoin(fansOf)} listeners also play this`);
  const others = closeTo.filter((name) => name !== artist);
  if (others.length > 0) parts.push(`${artist} is a related artist to ${listJoin(others)}`);
  else if (closeTo.includes(artist)) parts.push(`more from ${artist}`);
  const sentence = parts.join("; ");
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

export async function buildSeedPlaylist(
  seedIds: number[],
  deezer: DeezerFetch,
  options: BuildOptions = {},
): Promise<VibePlaylist> {
  const seeds = foundPicks(
    await Promise.all(
      seedIds.map((id) =>
        lookUp(deezer, `/track/${id}`, (body) => {
          const track = body as DeezerTrack;
          return track.artist?.id ? track : null;
        }),
      ),
    ),
    "Those songs aren't on Deezer any more. Search for others.",
  );
  // Two picks by one artist share one radio, so they count once.
  const artists = new Map<number, string>();
  for (const seed of seeds) artists.set(seed.artist.id!, seed.artist.name);

  const result = await playlistFromArtists(artists, new Set(seeds.map(songKey)), deezer, options);
  const used = seeds.filter((seed) => result.usedArtistIds.has(seed.artist.id!));
  const picked = used.length === 1 ? "1 song you picked" : `${used.length} songs you picked`;
  return {
    vibe: withVibe(`Like ${used.map((seed) => `“${seed.title}”`).join(" + ")}`, result),
    sourcePlaylistCount: result.usedArtistIds.size,
    basedOn: withVibeSources(picked, result),
    tracks: result.tracks,
    reserve: result.reserve,
    tuned: result.tuned,
    feeling: result.feeling,
    feelingUnchecked: result.feelingUnchecked,
  };
}

export async function buildArtistPlaylist(
  artistIds: number[],
  deezer: DeezerFetch,
  options: BuildOptions = {},
): Promise<VibePlaylist> {
  const found = foundPicks(
    await Promise.all(
      artistIds.map((id) =>
        lookUp(deezer, `/artist/${id}`, (body) => {
          const name = (body as { name?: string }).name;
          return name ? { id, name } : null;
        }),
      ),
    ),
    "Those artists aren't on Deezer any more. Search for others.",
  );
  const artists = new Map(found.map(({ id, name }) => [id, name]));
  const result = await playlistFromArtists(artists, new Set(), deezer, options);
  const nameList = [...artists].filter(([id]) => result.usedArtistIds.has(id)).map(([, name]) => name);

  const picked = nameList.length === 1 ? "1 artist you picked" : `${nameList.length} artists you picked`;
  return {
    vibe: withVibe(`Like ${nameList.join(" + ")}`, result),
    sourcePlaylistCount: nameList.length,
    basedOn: withVibeSources(picked, result),
    tracks: result.tracks,
    reserve: result.reserve,
    tuned: result.tuned,
    feeling: result.feeling,
    feelingUnchecked: result.feelingUnchecked,
  };
}

interface ArtistsResult extends Pick<VibePlaylist, "tracks" | "reserve" | "tuned" | "feeling" | "feelingUnchecked"> {
  /** The picks' artists whose listeners' songs could be loaded; the others added nothing. */
  usedArtistIds: Set<number>;
  /** When a vibe was added: the words searched, and how many of the playlist's songs fit it. */
  vibe: { searched: string; matched: number } | null;
}

/** "Like “Nightcall”" becomes "Like “Nightcall”, but summer", unless no song fit the vibe. */
function withVibe(title: string, result: ArtistsResult): string {
  return result.vibe && result.vibe.matched > 0 ? `${title}, but ${result.vibe.searched}` : title;
}

/** Says what the playlist is based on, and owns up when the added vibe matched nothing. */
function withVibeSources(picked: string, result: ArtistsResult): string {
  if (!result.vibe) return picked;
  const { searched, matched } = result.vibe;
  if (matched === 0) return `${picked} · no songs matched “${searched}”, so it's left out`;
  return `${picked} · ${matched} ${matched === 1 ? "song fits" : "songs fit"} “${searched}”`;
}

/**
 * The shared core: gathers what each artist's listeners play (and, with a
 * vibe, what listeners file under it), scores every song, and picks the
 * playlist. `exclude` holds song keys to leave out.
 */
async function playlistFromArtists(
  artists: Map<number, string>,
  exclude: Set<string>,
  deezer: DeezerFetch,
  options: BuildOptions,
): Promise<ArtistsResult> {
  const vibeText = options.vibe?.trim() || null;
  const [loaded, vibeEvidence] = await Promise.all([
    Promise.all([...artists].map(([artistId, name]) => loadListeners(deezer, artistId, name))),
    vibeText
      ? // A failed vibe search still leaves a playlist like the picks, just without the lean.
        evidenceOrShorter(vibeText, deezer, options.tuning).catch(
          (): PlaylistEvidence & { searched: string } => ({ searched: vibeText, loadedCount: 0, tally: new Map() }),
        )
      : Promise.resolve<(PlaylistEvidence & { searched: string }) | null>(null),
  ]);

  const listeners = loaded.filter((source) => source !== null);
  // Every song comes from a radio, so with none loaded this is Deezer failing, not the picks.
  if (listeners.length === 0) throw new Error("Couldn't load the radio for any of the picks");

  const pool = new Map<string, DeezerTrack>();
  for (const { radio } of listeners) {
    for (const track of radio) {
      const key = songKey(track);
      if (track.readable !== false && !exclude.has(key) && !pool.has(key)) pool.set(key, track);
    }
  }
  // Vibe songs join when they're by an artist the picks' listeners play (a pick,
  // a related artist, or anyone on their radio), so the playlist leans into the
  // vibe but still sounds like the picks.
  const nearbyArtists = new Set(
    listeners.flatMap((source) => [
      source.name.toLowerCase(),
      ...source.related.keys(),
      ...source.radio.map((track) => track.artist.name.toLowerCase()),
    ]),
  );
  for (const [key, { track }] of vibeEvidence?.tally ?? []) {
    if (exclude.has(key) || pool.has(key) || !nearbyArtists.has(track.artist.name.toLowerCase())) continue;
    pool.set(key, track);
  }

  const candidates: (Candidate & { onlyFrom?: string; pickHits: number; vibeHits: number })[] = [];
  for (const [key, track] of pool) {
    const artist = track.artist.name;
    const fansOf: string[] = [];
    const closeTo: string[] = [];
    let hits = 0;
    let evidence = 0;
    for (const source of listeners) {
      const onRadio = source.radio.some((song) => songKey(song) === key);
      const relatedWeight =
        artist.toLowerCase() === source.name.toLowerCase() ? 1 : (source.related.get(artist.toLowerCase()) ?? 0);
      const related = relatedWeight > 0;
      if (onRadio) fansOf.push(source.name);
      if (related) closeTo.push(source.name);
      if (onRadio || related) hits += 1;
      evidence += (onRadio ? 1 : 0) + relatedWeight;
    }
    const onlyFrom = hits === 1 ? (fansOf[0] ?? closeTo[0]) : undefined;
    const vibeTally = vibeEvidence?.tally.get(key);
    candidates.push({
      track,
      hits: hits + (vibeTally?.hits ?? 0),
      evidence: evidence + (vibeTally?.evidence ?? 0),
      reason: reasonFor(fansOf, closeTo, artist, vibeTally?.hits, vibeEvidence?.searched),
      sources: vibeTally?.sources,
      onlyFrom,
      pickHits: hits,
      vibeHits: vibeTally?.evidence ?? 0,
    });
  }

  // Songs several picks point to go first. After them, picks take turns: each
  // pick's best song, then each pick's second best, so no pick fills the list.
  const SHARED_FIRST = 1000;
  const byPick = Map.groupBy(
    candidates.filter((candidate) => candidate.onlyFrom),
    (candidate) => candidate.onlyFrom!,
  );
  for (const songs of byPick.values()) {
    songs.sort((a, b) => b.evidence - a.evidence || b.track.rank - a.track.rank);
    songs.forEach((candidate, turn) => (candidate.priority = candidate.evidence / 10 - turn));
  }
  for (const candidate of candidates) {
    if (!candidate.onlyFrom) candidate.priority = SHARED_FIRST + candidate.evidence;
  }
  // With a vibe: songs that fit both the picks and the vibe go first. Songs only
  // the vibe points to join the shared songs when at least two listeners filed
  // them under it; with less, they wait until each pick has had a few turns.
  const BOTH_FIRST = 10_000;
  const STRONG_VIBE = 2;
  const WEAK_VIBE_WAITS = 3;
  for (const candidate of candidates) {
    if (candidate.vibeHits === 0) continue;
    if (candidate.pickHits > 0) candidate.priority = BOTH_FIRST + candidate.vibeHits * 100 + candidate.evidence;
    else if (candidate.vibeHits >= STRONG_VIBE) candidate.priority = SHARED_FIRST + candidate.vibeHits;
    else candidate.priority = candidate.vibeHits / 10 - WEAK_VIBE_WAITS;
  }

  const picked = await pickTracks(candidates, deezer, options);
  const vibeKeys = new Set(candidates.filter((candidate) => candidate.vibeHits > 0).map((c) => c.track.id));
  return {
    ...picked,
    usedArtistIds: new Set(listeners.map((source) => source.artistId)),
    vibe: vibeEvidence
      ? { searched: vibeEvidence.searched, matched: picked.tracks.filter((t) => vibeKeys.has(t.id)).length }
      : null,
  };
}
