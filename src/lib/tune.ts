// "Tune it": narrowing any playlist by decade, skipped genres, blocked
// artists, clean lyrics only, originals only, how well known the songs are, or how they feel.
//
// Deezer's song lists don't say when a song came out or what genre it is, so
// those two filters look up each song's album. Lookups are cached, run a few at
// a time (Deezer allows about 50 requests per 5 seconds), go best songs first,
// and stop once there are enough songs for the playlist. Album dates are the
// album's, so a classic on a later compilation counts as the later year.

import type { DeezerFetch, DeezerTrack } from "./deezer";
import { FEELINGS, type Feeling } from "./feelings";

export const DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020] as const;
export const MAX_BLOCKED_ARTISTS = 10;
/** "hits": the better-known half of the songs found; "deep": the lesser-known half. */
export const MIXES = ["hits", "deep"] as const;
export type Mix = (typeof MIXES)[number];
const MAX_ARTIST_NAME_LENGTH = 100;

export interface Tuning {
  /** First year of the decade, such as 1980, or null for any era. */
  decade: number | null;
  /** Deezer genre ids to leave out. */
  skipGenreIds: number[];
  /** A Deezer genre id to keep only songs from (such as rock), or null for any genre. */
  onlyGenreId: number | null;
  /** Artist names to leave out, compared without case. */
  blockedArtists: string[];
  /** Leave out songs with explicit lyrics. */
  cleanOnly: boolean;
  /** Leave out remixes, live, sped-up, slowed and other alternate versions (see isAlternateVersion). */
  originalsOnly: boolean;
  /** Only well-known songs, only deep cuts, or null for both. */
  mix: Mix | null;
  /** Lean toward songs that sound like this (see feelings.ts), or null for any. */
  feeling: Feeling | null;
}

export const NO_TUNING: Tuning = {
  decade: null,
  skipGenreIds: [],
  onlyGenreId: null,
  blockedArtists: [],
  cleanOnly: false,
  originalsOnly: false,
  mix: null,
  feeling: null,
};

/** How listeners write a decade in playlist names: 1980 → "80s", 2000 → "2000s". */
export function decadeLabel(decade: number): string {
  return decade < 2000 ? `${String(decade).slice(2)}s` : `${decade}s`;
}

export function isTuned(tuning: Tuning): boolean {
  return (
    tuning.decade !== null ||
    tuning.skipGenreIds.length > 0 ||
    tuning.onlyGenreId !== null ||
    tuning.blockedArtists.length > 0 ||
    tuning.cleanOnly ||
    tuning.originalsOnly ||
    tuning.mix !== null ||
    tuning.feeling !== null
  );
}

/** Reads tuning from a playlist request's query string; returns an error message when it's invalid. */
export function parseTuning(params: URLSearchParams): Tuning | string {
  const decadeText = params.get("decade");
  const decade = decadeText === null ? null : Number(decadeText);
  if (decade !== null && !(DECADES as readonly number[]).includes(decade)) {
    return "Pick a decade from the list.";
  }

  const skipText = params.get("skipGenres");
  const skipGenreIds = skipText ? skipText.split(",").map(Number) : [];
  if (skipGenreIds.some((id) => !Number.isInteger(id) || id <= 0)) return "Pick genres to skip from the list.";

  const onlyText = params.get("onlyGenre");
  const onlyGenreId = onlyText === null ? null : Number(onlyText);
  if (onlyGenreId !== null && (!Number.isInteger(onlyGenreId) || onlyGenreId <= 0)) return "Pick a genre from the list.";

  const blockedArtists = params
    .getAll("block")
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
  if (blockedArtists.length > MAX_BLOCKED_ARTISTS || blockedArtists.some((name) => name.length > MAX_ARTIST_NAME_LENGTH)) {
    return `Block up to ${MAX_BLOCKED_ARTISTS} artists.`;
  }

  const mixText = params.get("mix");
  if (mixText !== null && !(MIXES as readonly string[]).includes(mixText)) return "Pick hits, balanced or deep cuts.";
  const mix = mixText as Mix | null;

  const feelText = params.get("feel");
  if (feelText !== null && !(FEELINGS as readonly string[]).includes(feelText)) return "Pick a feeling from the list.";
  const feeling = feelText as Feeling | null;

  return {
    decade,
    skipGenreIds,
    onlyGenreId,
    blockedArtists,
    cleanOnly: params.get("clean") === "1",
    originalsOnly: params.get("originals") === "1",
    mix,
    feeling,
  };
}

/** The query-string parameters tuning uses, so a page link can swap them out. */
export const TUNING_KEYS = ["decade", "skipGenres", "onlyGenre", "block", "clean", "originals", "mix", "feel"] as const;

/**
 * A link parameter's name, decoded. A stray "%" (a hand-typed "&50%off", a link mangled in a
 * chat) can't be decoded and used to throw, so the playlist never loaded; such a name can't be
 * one of Tune it's, so it's kept as written.
 */
function linkKeyName(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * A page address's query string ("?v=late%20night%20drive") with its tuning replaced. The page's
 * own parameters are kept exactly as written, so links stay readable ("%20", not "+").
 */
export function withTuning(search: string, tuning: Tuning): string {
  const kept = search
    .replace(/^\?/, "")
    .split("&")
    .filter((part) => part && !(TUNING_KEYS as readonly string[]).includes(linkKeyName(part.split("=")[0])));
  const tuned = tuningParams(tuning).toString();
  const query = [...kept, ...(tuned ? [tuned] : [])].join("&");
  return query ? `?${query}` : "";
}

/** A page address ("/vibe?v=road%20trip") with the given tuning in it. */
export function linkWithTuning(path: string, tuning: Tuning): string {
  const query = path.indexOf("?");
  return query < 0 ? path + withTuning("", tuning) : path.slice(0, query) + withTuning(path.slice(query), tuning);
}

/** Tuning from a shared page link; a broken or hand-edited link just starts untuned. */
export function tuningFromLink(params: URLSearchParams): Tuning {
  const whole = parseTuning(params);
  if (typeof whole !== "string") return whole;
  // Something in the link is broken (cut off, like "feel=cal", or hand-edited): read each setting
  // on its own, so only that one is ignored and the rest, like Clean lyrics, still apply.
  const tuning: Tuning = { ...NO_TUNING };
  for (const key of TUNING_KEYS) {
    const alone = new URLSearchParams();
    for (const value of params.getAll(key)) alone.append(key, value);
    const parsed = parseTuning(alone);
    if (typeof parsed === "string") continue;
    const field = TUNING_FIELD_FOR_KEY[key];
    Object.assign(tuning, { [field]: parsed[field] });
  }
  return tuning;
}

/** Which Tuning setting each link parameter holds. */
const TUNING_FIELD_FOR_KEY: Record<(typeof TUNING_KEYS)[number], keyof Tuning> = {
  decade: "decade",
  skipGenres: "skipGenreIds",
  onlyGenre: "onlyGenreId",
  block: "blockedArtists",
  clean: "cleanOnly",
  originals: "originalsOnly",
  mix: "mix",
  feel: "feeling",
};

/** Turns tuning back into query-string parameters (the reverse of parseTuning). */
export function tuningParams(tuning: Tuning): URLSearchParams {
  const params = new URLSearchParams();
  if (tuning.decade !== null) params.set("decade", String(tuning.decade));
  if (tuning.skipGenreIds.length > 0) params.set("skipGenres", tuning.skipGenreIds.join(","));
  if (tuning.onlyGenreId !== null) params.set("onlyGenre", String(tuning.onlyGenreId));
  for (const name of tuning.blockedArtists) params.append("block", name);
  if (tuning.cleanOnly) params.set("clean", "1");
  if (tuning.originalsOnly) params.set("originals", "1");
  if (tuning.mix !== null) params.set("mix", tuning.mix);
  if (tuning.feeling !== null) params.set("feel", tuning.feeling);
  return params;
}

/** Words in a title's brackets or after its dash that mean it isn't the original recording. */
const ALTERNATE_VERSION =
  /\b(remix(es|ed)?|rmx|live|sped[ -]?up|speed[ -]?up|slowed|reverb|nightcore|acoustic|instrumental|karaoke|8d|a ?cappella|acapella|cover|bootleg|mashup|vip|slower|lo-?fi)\b/i;

/** A sped-up or slowed upload often just adds the words to the end of its title: "505 sped up". */
const ALTERNATE_VERSION_ENDING = /\s(sped[ -]?up|(super )?slowed( ?[+&] ?reverb| and reverb)?|nightcore)\s*$/i;

/**
 * Whether a song is an alternate version: "Crazy (Nôze Remix)", "Yellow - Live in Paris",
 * "Snowfall (sped up)", "505 sped up", or anything by a "Nightcore …" channel. Otherwise only the
 * parts in brackets or after " - " are read, so songs called "Live Forever" or "Remix" stay in.
 * "Remastered", "Radio Edit" and "feat." don't count. A version named only by its album ("Old
 * Songs But It's Lofi Fruits Remix") isn't caught, since remix albums often carry the original too.
 */
export function isAlternateVersion(title: string, artist = ""): boolean {
  if (/^nightcore\b/i.test(artist.trim())) return true;
  if (ALTERNATE_VERSION_ENDING.test(title.replace(/[([][^)\]]*[)\]]/g, " "))) return true;
  const parts = [...title.matchAll(/[([]([^)\]]*)[)\]]/g)].map((match) => match[1]);
  const dash = title.indexOf(" - ");
  if (dash >= 0) parts.push(title.slice(dash + 3));
  return parts.some((part) => ALTERNATE_VERSION.test(part) && !/^\s*(feat|ft|with)\b/i.test(part));
}

/**
 * Keeps the better-known or lesser-known half of the songs (already in ranked
 * order), split at the middle of their Deezer popularity rank, so "deep cuts"
 * still means songs that fit, just ones fewer people play.
 */
export function applyMix<T extends { track: { rank: number } }>(ranked: T[], mix: Mix | null): T[] {
  if (mix === null || ranked.length < 2) return ranked;
  const ranks = ranked.map(({ track }) => track.rank).sort((a, b) => a - b);
  const middle = ranks[Math.floor(ranks.length / 2)];
  return ranked.filter(({ track }) => (mix === "hits" ? track.rank >= middle : track.rank < middle));
}

interface AlbumInfo {
  year: number | null;
  genreIds: number[];
}

const ALBUM_LOOKUP_LIMIT = 80;
const LOOKUPS_AT_ONCE = 6;
const MAX_CACHED_ALBUMS = 5000;
/** Lookups in progress or done, so songs from one album share a single request. */
const albumCache = new Map<number, Promise<AlbumInfo | null>>();

/** Release years of albums already looked up, so other steps can read them without waiting. */
const albumYears = new Map<number, number>();

/** An album's release year if an earlier lookup found it, else null (nothing is fetched). */
export function knownAlbumYear(albumId: number | undefined): number | null {
  return albumId === undefined ? null : (albumYears.get(albumId) ?? null);
}

/** Empties the album cache (for tests). */
export function clearAlbumCache() {
  albumCache.clear();
  albumYears.clear();
}

function lookUpAlbum(deezer: DeezerFetch, albumId: number): Promise<AlbumInfo | null> {
  const cached = albumCache.get(albumId);
  if (cached) return cached;
  if (albumCache.size >= MAX_CACHED_ALBUMS) {
    albumCache.clear();
    albumYears.clear();
  }
  const lookup = fetchAlbum(deezer, albumId).then((info) => {
    // A failed lookup isn't remembered, so a later request can try again.
    if (!info) albumCache.delete(albumId);
    else if (info.year !== null) albumYears.set(albumId, info.year);
    return info;
  });
  albumCache.set(albumId, lookup);
  return lookup;
}

async function fetchAlbum(deezer: DeezerFetch, albumId: number): Promise<AlbumInfo | null> {
  let album: {
    release_date?: string;
    genre_id?: number;
    genres?: { data?: { id: number }[] };
    error?: unknown;
  };
  try {
    album = (await deezer(`/album/${albumId}`)) as typeof album;
  } catch {
    return null;
  }
  if (album.error) return null;
  const year = Number(album.release_date?.slice(0, 4));
  const genreIds = new Set((album.genres?.data ?? []).map((genre) => genre.id));
  if (album.genre_id && album.genre_id > 0) genreIds.add(album.genre_id);
  return { year: Number.isInteger(year) && year > 0 ? year : null, genreIds: [...genreIds] };
}

function fitsAlbum(info: AlbumInfo | null, tuning: Tuning): boolean {
  if (!info) return false;
  if (tuning.decade !== null && (info.year === null || info.year < tuning.decade || info.year > tuning.decade + 9)) {
    return false;
  }
  if (tuning.onlyGenreId !== null && !info.genreIds.includes(tuning.onlyGenreId)) return false;
  return !info.genreIds.some((id) => tuning.skipGenreIds.includes(id));
}

/** Words of a name, without case, accents or punctuation: "Tyler, The Creator" → tyler the creator. */
function nameWords(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}$]+/u)
    .filter((word) => word.length > 0);
}

/**
 * Whether an artist is the one blocked: the same name, or the blocked words appearing whole in
 * it, so "Kanye" blocks "Kanye West" and "Tyler" blocks "Tyler, The Creator", but "Ye" doesn't
 * block "Yeat".
 */
export function isBlockedArtist(artist: string, blocked: string): boolean {
  const artistWords = nameWords(artist);
  const blockedWords = nameWords(blocked);
  if (blockedWords.length === 0) return false;
  for (let start = 0; start + blockedWords.length <= artistWords.length; start++) {
    if (blockedWords.every((word, index) => artistWords[start + index] === word)) return true;
  }
  return false;
}

/**
 * Keeps the songs (already in ranked order) that fit the tuning, stopping once
 * `wanted` songs are kept. Songs whose album can't be looked up are left out
 * when a decade or genre filter is on, since we can't tell whether they fit.
 */
export async function applyTuning<T extends { track: DeezerTrack }>(
  ranked: T[],
  tuning: Tuning,
  deezer: DeezerFetch,
  wanted: number,
): Promise<T[]> {
  const cheap = ranked.filter(
    ({ track }) =>
      !tuning.blockedArtists.some((name) => isBlockedArtist(track.artist.name, name)) &&
      !(tuning.cleanOnly && track.explicit_lyrics) &&
      !(tuning.originalsOnly && isAlternateVersion(track.title, track.artist.name)),
  );
  if (tuning.decade === null && tuning.skipGenreIds.length === 0 && tuning.onlyGenreId === null) return cheap;

  const kept: T[] = [];
  let looked = 0;
  for (let start = 0; start < cheap.length && kept.length < wanted && looked < ALBUM_LOOKUP_LIMIT; ) {
    const batch = cheap.slice(start, start + LOOKUPS_AT_ONCE);
    start += batch.length;
    const infos = await Promise.all(
      batch.map(({ track }) => (track.album.id ? lookUpAlbum(deezer, track.album.id) : Promise.resolve(null))),
    );
    looked += batch.length;
    batch.forEach((entry, index) => {
      if (fitsAlbum(infos[index], tuning)) kept.push(entry);
    });
  }
  return kept;
}
