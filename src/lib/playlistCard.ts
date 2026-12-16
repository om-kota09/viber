// The picture "Share as image" makes of a playlist: what the browser sends for it, how the server
// checks that, and the colours it's drawn in. Album covers are left out on purpose (whether
// Deezer's terms allow them in a shared picture is an open question in SOURCES.md).

import { MIN_MEASURED_FOR_SHAPE } from "./energyShape";
import { FEELING_LABELS, FEELINGS, type Feeling } from "./feelings";
import { formatPlaylistLength, songCount } from "./format";

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;
/** Songs sent for the picture, and the ones it lists by name. */
export const CARD_MAX_SONGS = 12;
export const CARD_SHOWN_SONGS = 8;
export const CARD_TITLE_LIMIT = 120;
export const CARD_FIELD_LIMIT = 100;
/** Energies sent for the line, one per song in the whole playlist. */
export const CARD_MAX_ENERGIES = 60;
/** The most a request for a picture may weigh, well over what 12 songs need. */
export const CARD_BODY_LIMIT = 16_000;

export interface CardSong {
  title: string;
  artist: string;
  /** How well it fits, 0 to 1; left out where there's none (saved playlists). */
  fit?: number;
}

export interface PlaylistCard {
  title: string;
  /** Songs in the whole playlist, which may be more than the ones sent. */
  songCount: number;
  lengthSeconds: number;
  feeling?: Feeling;
  /** The first songs, in list order. */
  songs: CardSong[];
  /** Every song's energy (0 calm to 1 energetic) in list order, null where unmeasured. */
  energy?: (number | null)[];
  /** The covers' hue (0–360) for the background; left out, it's the brand gradient. */
  hue?: number;
}

const CARD_KEYS = new Set(["title", "songCount", "lengthSeconds", "feeling", "songs", "energy", "hue"]);
const SONG_KEYS = new Set(["title", "artist", "fit"]);
/**
 * Anything that reads as a web address: "scheme://", "www.", "mailto:x" and the like, or a bare
 * domain on a common ending ("example.com"). The picture only ever shows names and numbers.
 */
const URL_PATTERN =
  "[a-z][a-z0-9+.-]*:\\/\\/|www\\.|\\b(?:javascript|vbscript|mailto|data|tel):(?=\\S)|\\b[a-z0-9-]+\\.(?:com|net|org|io|app|ly|gg|xyz|ru)\\b";
const LOOKS_LIKE_URL = new RegExp(URL_PATTERN, "i");
const EVERY_URL_PART = new RegExp(URL_PATTERN, "gi");
const MAX_PLAYLIST_SONGS = 1000;
const MAX_LENGTH_SECONDS = 1000 * 60 * 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function isText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim() !== "" && value.length <= limit && !LOOKS_LIKE_URL.test(value);
}

function isWholeNumber(value: unknown, min: number, max: number): value is number {
  return Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
}

function isFraction(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function parseSong(value: unknown): CardSong | null {
  if (!isRecord(value) || !hasOnlyKeys(value, SONG_KEYS)) return null;
  if (!isText(value.title, CARD_FIELD_LIMIT) || !isText(value.artist, CARD_FIELD_LIMIT)) return null;
  if (value.fit !== undefined && !isFraction(value.fit)) return null;
  return { title: value.title, artist: value.artist, ...(value.fit !== undefined && { fit: value.fit }) };
}

/** The picture asked for, or null for anything not exactly as described above. */
export function parsePlaylistCard(body: unknown): PlaylistCard | null {
  if (!isRecord(body) || !hasOnlyKeys(body, CARD_KEYS)) return null;
  const { title, feeling, hue, energy } = body;
  if (!isText(title, CARD_TITLE_LIMIT)) return null;
  if (!isWholeNumber(body.songCount, 1, MAX_PLAYLIST_SONGS)) return null;
  if (!isWholeNumber(body.lengthSeconds, 0, MAX_LENGTH_SECONDS)) return null;
  if (feeling !== undefined && !FEELINGS.includes(feeling as Feeling)) return null;
  if (hue !== undefined && !(typeof hue === "number" && Number.isFinite(hue) && hue >= 0 && hue <= 360)) return null;
  if (!Array.isArray(body.songs) || body.songs.length === 0 || body.songs.length > CARD_MAX_SONGS) return null;
  if (body.songs.length > body.songCount) return null;
  const songs = body.songs.map(parseSong);
  if (songs.some((song) => song === null)) return null;
  if (energy !== undefined) {
    if (!Array.isArray(energy) || energy.length > CARD_MAX_ENERGIES || energy.length !== body.songCount) return null;
    if (!energy.every((value) => value === null || isFraction(value))) return null;
  }
  return {
    title,
    songCount: body.songCount,
    lengthSeconds: body.lengthSeconds,
    songs: songs as CardSong[],
    ...(feeling !== undefined && { feeling: feeling as Feeling }),
    ...(energy !== undefined && { energy: energy as (number | null)[] }),
    ...(hue !== undefined && { hue }),
  };
}

/** Text cut to fit a limit, ending in "…" when it was cut. */
function clip(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`;
}

/**
 * Text cut to fit, with anything that reads as a web address broken up ("www.radio.com" becomes
 * "www radio com"), so a vibe or song name like that can't make the server turn the picture down.
 */
function cardText(text: string, limit: number, fallback: string): string {
  let shown = clip(text, limit);
  while (LOOKS_LIKE_URL.test(shown)) {
    shown = shown.replace(EVERY_URL_PART, (part) => part.replace(/[:./]+/g, " ")).replace(/\s+/g, " ");
  }
  return shown.trim() || fallback;
}

/**
 * The picture's request from what's on screen: long names are shortened to fit, anything that
 * reads as a web address is broken up (the server accepts none), and the energy
 * line is only sent when enough songs were measured to draw one.
 */
export function makePlaylistCard({
  title,
  songs,
  feeling,
  energy,
  hue,
}: {
  title: string;
  songs: { title: string; artist: string; durationSeconds: number; fitScore?: number }[];
  feeling?: Feeling;
  energy?: (number | null)[];
  hue?: number | null;
}): PlaylistCard {
  const measured = energy?.filter((value) => value !== null).length ?? 0;
  const drawEnergy = energy && measured >= MIN_MEASURED_FOR_SHAPE && energy.length <= CARD_MAX_ENERGIES;
  return {
    title: cardText(title, CARD_TITLE_LIMIT, "Playlist"),
    songCount: songs.length,
    lengthSeconds: songs.reduce((sum, song) => sum + song.durationSeconds, 0),
    songs: songs.slice(0, CARD_MAX_SONGS).map((song) => ({
      title: cardText(song.title, CARD_FIELD_LIMIT, "Untitled"),
      artist: cardText(song.artist, CARD_FIELD_LIMIT, "Unknown artist"),
      ...(song.fitScore !== undefined && { fit: song.fitScore }),
    })),
    ...(feeling && { feeling }),
    ...(drawEnergy && { energy }),
    ...(hue !== null && hue !== undefined && { hue }),
  };
}

/** "12 songs · 50 min · Feel: Calm", under the picture's title. */
export function cardSummary(card: PlaylistCard): string {
  const parts = [songCount(card.songCount), formatPlaylistLength(card.lengthSeconds)];
  if (card.feeling) parts.push(`Feel: ${FEELING_LABELS[card.feeling]}`);
  return parts.join(" · ");
}

/** The hue of a cover tint like "hsl(212 60% 50%)" (see coverTint.ts), or null without one. */
export function hueOfTint(tint: string | null): number | null {
  const match = tint && /^hsl\((\d+(?:\.\d+)?)\s/.exec(tint);
  return match ? Number(match[1]) : null;
}

/** An HSL colour (hue 0–360, saturation and lightness 0–100) as "#rrggbb". */
export function hslToHex(hue: number, saturation: number, lightness: number): string {
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = s * Math.min(l, 1 - l);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const value = l - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/**
 * The two ends of the picture's background for a cover hue: deep enough at every hue (yellow is
 * the lightest) that white words on it stay readable.
 */
export function cardColors(hue: number): [string, string] {
  return [hslToHex(hue, 55, 28), hslToHex((hue + 30) % 360, 50, 14)];
}
