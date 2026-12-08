// Talking to Deezer's free public API (no key needed), shared by every feature.

import { apiBase } from "./apiBase";

const DEEZER_API = apiBase(process.env.DEEZER_API_URL, "https://api.deezer.com");

/** Fetches a Deezer API path (such as "/search/playlist?q=...") and returns parsed JSON. */
export type DeezerFetch = (path: string) => Promise<unknown>;

/** Deezer allows about 50 requests per 5 seconds and answers "Quota limit exceeded" (code 4) past that. */
const QUOTA_ERROR_CODE = 4;
const QUOTA_RETRIES = 2;
const QUOTA_RETRY_DELAY_MS = 1100;

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const MAX_CACHED_ANSWERS = 500;

/**
 * How long one of Deezer's answers can be reused. Single songs are never
 * reused: their preview links expire 15 minutes after they're handed out, and
 * /track/ is how Viber gets a fresh one. Albums and the genre list don't change.
 */
export function cacheLifetime(path: string): number {
  if (path.startsWith("/track/")) return 0;
  if (path.startsWith("/album/") || path === "/genre") return DAY_MS;
  return 10 * MINUTE_MS;
}

/**
 * Remembers Deezer's answers for cacheLifetime, so several people making the
 * same playlist don't each ask Deezer again (and stay well under its rate
 * limit). Identical requests at the same moment share one call; failures and
 * Deezer's error answers are never remembered.
 */
export function withCache(
  fetcher: DeezerFetch,
  { now = Date.now, maxAnswers = MAX_CACHED_ANSWERS }: { now?: () => number; maxAnswers?: number } = {},
): DeezerFetch {
  const answers = new Map<string, { body: unknown; expires: number }>();
  const inFlight = new Map<string, Promise<unknown>>();

  return (path) => {
    const lifetime = cacheLifetime(path);
    if (lifetime === 0) return fetcher(path);

    const cached = answers.get(path);
    if (cached && cached.expires > now()) return Promise.resolve(cached.body);
    answers.delete(path);

    const pending = inFlight.get(path);
    if (pending) return pending;

    const request = fetcher(path)
      .then((body) => {
        if (!(body as { error?: unknown } | null)?.error) {
          // Oldest first in a Map, so dropping the first entry forgets the oldest answer.
          if (answers.size >= maxAnswers) answers.delete(answers.keys().next().value!);
          answers.set(path, { body, expires: now() + lifetime });
        }
        return body;
      })
      .finally(() => inFlight.delete(path));
    inFlight.set(path, request);
    return request;
  };
}

const fetchDeezerFresh: DeezerFetch = async (path) => {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${DEEZER_API}${path}`, { signal: AbortSignal.timeout(8000) });
    // Deezer's firewall answers some search words ("alert(1)", "select * from") with a 403 page.
    // That's those words, not Deezer being down, so it's a search that found nothing.
    if (response.status === 403 && path.startsWith("/search/")) return { data: [] };
    if (!response.ok) {
      throw new Error(`Deezer returned HTTP ${response.status}`);
    }
    const body = await response.json();
    if (body?.error?.code !== QUOTA_ERROR_CODE || attempt === QUOTA_RETRIES) return body;
    await new Promise((resolve) => setTimeout(resolve, QUOTA_RETRY_DELAY_MS));
  }
};

/** Deezer's API, with answers remembered for a while (see withCache). */
export const fetchDeezer: DeezerFetch = withCache(fetchDeezerFresh);

export interface DeezerTrack {
  id: number;
  title: string;
  readable?: boolean;
  duration: number;
  rank: number;
  explicit_lyrics?: boolean;
  preview?: string;
  link: string;
  /** The standard song code, used to look up how a song feels (see feelings.ts). */
  isrc?: string;
  artist: { id?: number; name: string };
  album: { id?: number; title: string; cover_medium?: string; cover_small?: string };
}

export interface DeezerList<T> {
  data?: T[];
  error?: { message?: string };
}

/** Reads a Deezer list response, throwing if Deezer reported an error. */
export async function deezerList<T>(deezer: DeezerFetch, path: string): Promise<T[]> {
  const page = (await deezer(path)) as DeezerList<T>;
  if (page.error) {
    throw new Error(`Deezer request failed: ${page.error.message ?? "unknown error"}`);
  }
  return page.data ?? [];
}

/** A song someone can pick as a starting point. */
export interface SongChoice {
  id: number;
  title: string;
  artist: string;
  artworkUrl: string | null;
}

/** An artist someone can pick as a starting point. */
export interface ArtistChoice {
  id: number;
  name: string;
  fans: number;
  artworkUrl: string | null;
}

interface DeezerArtist {
  id: number;
  name: string;
  nb_fan?: number;
  picture_small?: string;
}

export const MAX_SEARCH_QUERY_LENGTH = 100;

/**
 * Search words as sent to Deezer. Deezer's firewall turns away searches that look like web
 * page code ("<script>…") with an "Access Denied" page, which would read as Deezer being down;
 * angle brackets mean nothing in a song, artist or vibe search, so they're left out.
 */
export function searchWords(text: string): string {
  return text.replace(/[<>]/g, " ").replace(/\s+/g, " ").trim();
}
const SEARCH_LIMIT = 8;

/** Finds songs by title or artist, skipping ones Deezer can't play and repeated versions. */
export async function searchSongs(query: string, deezer: DeezerFetch): Promise<SongChoice[]> {
  const words = searchWords(query);
  if (!words) return [];
  const tracks = await deezerList<DeezerTrack>(
    deezer,
    `/search/track?q=${encodeURIComponent(words)}&limit=${SEARCH_LIMIT * 2}`,
  );
  const seen = new Set<string>();
  const choices: SongChoice[] = [];
  for (const track of tracks) {
    if (track.readable === false) continue;
    const key = `${track.artist.name}::${track.title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    choices.push({
      id: track.id,
      title: track.title,
      artist: track.artist.name,
      artworkUrl: track.album.cover_small ?? null,
    });
    if (choices.length === SEARCH_LIMIT) break;
  }
  return choices;
}

/** Finds artists by name, most-followed first as Deezer ranks them. */
export async function searchArtists(query: string, deezer: DeezerFetch): Promise<ArtistChoice[]> {
  const words = searchWords(query);
  if (!words) return [];
  const artists = await deezerList<DeezerArtist>(
    deezer,
    `/search/artist?q=${encodeURIComponent(words)}&limit=${SEARCH_LIMIT}`,
  );
  return artists.map((artist) => ({
    id: artist.id,
    name: artist.name,
    fans: artist.nb_fan ?? 0,
    // Artists without a photo get a link with an empty image id ("/artist//56x56..."), which 404s.
    artworkUrl: artist.picture_small && !artist.picture_small.includes("/artist//") ? artist.picture_small : null,
  }));
}

/**
 * Deezer's preview links stop working 15 minutes after they're handed out
 * ("exp=" in the link is when, in seconds). True when this link has expired,
 * or will within a minute, so it should be swapped for a fresh one first.
 */
export function previewExpired(url: string, nowSeconds = Date.now() / 1000): boolean {
  // Deezer writes it as "?hdnea=exp=1793160841~acl=…", so "exp=" can follow "=".
  const expires = Number(url.match(/[?&~=]exp=(\d+)/)?.[1]);
  return Number.isFinite(expires) && expires > 0 && expires - 60 < nowSeconds;
}

/** Deezer's error code for an id it doesn't have ("no data"). */
export const NO_DATA_CODE = 800;

/** A fresh preview link for a song, or null when the song has none (or Deezer no longer has it). */
export async function freshPreview(trackId: number, deezer: DeezerFetch): Promise<string | null> {
  const track = (await deezer(`/track/${trackId}`)) as {
    preview?: string;
    error?: { message?: string; code?: number };
  };
  if (track.error?.code === NO_DATA_CODE) return null;
  if (track.error) throw new Error(`Deezer request failed: ${track.error.message ?? "unknown error"}`);
  return track.preview || null;
}
