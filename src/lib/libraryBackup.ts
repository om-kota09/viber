// A backup of everything this browser keeps for Viber (votes, liked and disliked songs, saved and
// recent playlists) as a file, and the checks and merge that read one back in, on this browser
// or another one. A backup is a file from outside, so nothing in it is trusted as it is.

import { isVote, type Vote } from "./feedback";
import { cleanPlaylistTitle } from "./format";
import { MAX_RECENT, type RecentPlaylist } from "./recent";
import type { RecommendedTrack } from "./recommend";

/** The parts of a song needed to show it again later. */
export type SongInfo = Pick<
  RecommendedTrack,
  "id" | "title" | "artist" | "album" | "artworkUrl" | "previewUrl" | "deezerUrl" | "durationSeconds" | "explicit"
>;

export interface LikedSong extends SongInfo {
  /** When it was liked, in milliseconds since 1970, for newest-first order. */
  likedAt: number;
}

export interface DislikedSong extends SongInfo {
  /** When it was disliked (or trashed), in milliseconds since 1970, for newest-first order. */
  dislikedAt: number;
}

export interface SavedPlaylist {
  id: string;
  title: string;
  basedOn: string;
  songs: SongInfo[];
  /** When it was first saved and last updated, in milliseconds since 1970. */
  savedAt: number;
  updatedAt: number;
}

/** Everything this browser keeps for Viber. */
export interface LibraryData {
  votes: Record<number, Vote>;
  liked: Record<number, LikedSong>;
  disliked: Record<number, DislikedSong>;
  saved: Record<string, SavedPlaylist>;
  recent: RecentPlaylist[];
}

const BACKUP_APP = "viber-library";
const BACKUP_VERSION = 1;
/** Far more than any real library (2,000 likes is about 1 MB), so a huge file is refused unread. */
export const MAX_BACKUP_BYTES = 10_000_000;

/** The backup file's text: readable JSON, marked as a Viber backup so restore can tell. */
export function makeBackup(library: LibraryData, now: Date): string {
  return JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), ...library }, null, 2);
}

/** "viber-library-2026-12-08.json", dated in the visitor's own time zone. */
export function backupFileName(now: Date): string {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0"));
  return `viber-library-${day.join("-")}.json`;
}

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function shortText(value: unknown, max = 500): string | null {
  return typeof value === "string" && value.trim() !== "" && value.length <= max ? value : null;
}

/** Only https addresses: the page puts these in images and links, where "javascript:" would run. */
function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

/** A song rebuilt from known fields only, or null when it's missing what the page needs. */
export function readSong(value: unknown): SongInfo | null {
  if (!isObject(value)) return null;
  const { id } = value;
  const title = shortText(value.title);
  const artist = shortText(value.artist);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || !title || !artist) return null;
  return {
    id,
    title,
    artist,
    album: typeof value.album === "string" && value.album.length <= 500 ? value.album : "",
    artworkUrl: httpsUrl(value.artworkUrl),
    previewUrl: httpsUrl(value.previewUrl),
    deezerUrl: httpsUrl(value.deezerUrl) ?? `https://www.deezer.com/track/${id}`,
    durationSeconds: isTime(value.durationSeconds) ? Math.round(value.durationSeconds) : 0,
    explicit: value.explicit === true,
  };
}

/** Each valid entry of a record, keyed by what `key` says; broken entries are left out. */
function readRecord<K extends string | number, T>(
  value: unknown,
  read: (entry: unknown) => T | null,
  key: (entry: T) => K,
): Record<K, T> {
  const result = {} as Record<K, T>;
  if (!isObject(value)) return result;
  for (const entry of Object.values(value)) {
    const item = read(entry);
    if (item) result[key(item)] = item;
  }
  return result;
}

export function readSaved(value: unknown): SavedPlaylist | null {
  if (!isObject(value)) return null;
  const id = shortText(value.id, 100);
  const title = typeof value.title === "string" ? cleanPlaylistTitle(value.title) : null;
  if (!id || !title || !Array.isArray(value.songs) || !isTime(value.savedAt) || !isTime(value.updatedAt)) return null;
  const songs = value.songs.map(readSong).filter((song) => song !== null);
  if (songs.length === 0) return null;
  return {
    id,
    title,
    basedOn: shortText(value.basedOn) ?? "a backup",
    songs,
    savedAt: value.savedAt,
    updatedAt: value.updatedAt,
  };
}

/** Only this site's own pages ("/vibe?v=…"), never another site or a script. */
function readRecent(value: unknown): RecentPlaylist | null {
  if (!isObject(value)) return null;
  const href = shortText(value.href, 2000);
  const title = shortText(value.title);
  if (!href || !href.startsWith("/") || href.startsWith("//") || href.includes("\\") || !title || !isTime(value.madeAt)) {
    return null;
  }
  return { href, title, madeAt: value.madeAt };
}

/**
 * The library in a backup file's text, keeping only entries that check out, or null when the
 * text isn't a Viber backup at all.
 */
export function readBackup(text: string): LibraryData | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(parsed) || parsed.app !== BACKUP_APP || parsed.version !== BACKUP_VERSION) return null;

  const votes: Record<number, Vote> = {};
  if (isObject(parsed.votes)) {
    for (const [id, vote] of Object.entries(parsed.votes)) {
      if (/^[1-9]\d{0,15}$/.test(id) && isVote(vote)) votes[Number(id)] = vote;
    }
  }
  const liked = readRecord(
    parsed.liked,
    (entry) => {
      const song = readSong(entry);
      return song && isObject(entry) && isTime(entry.likedAt) ? { ...song, likedAt: entry.likedAt } : null;
    },
    (song) => song.id,
  );
  const disliked = readRecord(
    parsed.disliked,
    (entry) => {
      const song = readSong(entry);
      return song && isObject(entry) && isTime(entry.dislikedAt) ? { ...song, dislikedAt: entry.dislikedAt } : null;
    },
    (song) => song.id,
  );
  const saved = readRecord(parsed.saved, readSaved, (playlist) => playlist.id);
  const recent = Array.isArray(parsed.recent)
    ? parsed.recent.map(readRecent).filter((entry) => entry !== null)
    : [];
  return { votes, liked, disliked, saved, recent };
}

/** How many of each a backup has: what Download and Restore report. */
export interface LibraryCounts {
  liked: number;
  disliked: number;
  saved: number;
}

export function countLibrary(library: LibraryData): LibraryCounts {
  return {
    liked: Object.keys(library.liked).length,
    disliked: Object.keys(library.disliked).length,
    saved: Object.keys(library.saved).length,
  };
}

/**
 * This browser's library with a backup added in. Nothing here is removed. A song this browser
 * has already voted on keeps this browser's vote; a playlist on both keeps the newer copy.
 * Returns what's new (or newer) here.
 */
export function mergeLibrary(
  current: LibraryData,
  backup: LibraryData,
): { library: LibraryData; added: LibraryCounts & { updated: number } } {
  // A liked or disliked song in the backup counts as that vote even if its vote entry is missing.
  const backupVotes: Record<number, Vote> = { ...backup.votes };
  for (const id of Object.keys(backup.liked).map(Number)) backupVotes[id] ??= "like";
  for (const id of Object.keys(backup.disliked).map(Number)) backupVotes[id] ??= "dislike";
  const votes = { ...backupVotes, ...current.votes };

  const liked = { ...current.liked };
  for (const song of Object.values(backup.liked)) {
    const here = liked[song.id];
    if (votes[song.id] === "like" && (!here || song.likedAt > here.likedAt)) liked[song.id] = song;
  }
  const disliked = { ...current.disliked };
  for (const song of Object.values(backup.disliked)) {
    const here = disliked[song.id];
    if (votes[song.id] === "dislike" && (!here || song.dislikedAt > here.dislikedAt)) disliked[song.id] = song;
  }

  const saved = { ...current.saved };
  let updated = 0;
  for (const playlist of Object.values(backup.saved)) {
    const here = saved[playlist.id];
    if (here && playlist.updatedAt > here.updatedAt) updated++;
    if (!here || playlist.updatedAt > here.updatedAt) saved[playlist.id] = playlist;
  }

  const hrefs = new Set(current.recent.map((entry) => entry.href));
  const recent = [...current.recent, ...backup.recent.filter((entry) => !hrefs.has(entry.href))]
    .sort((a, b) => b.madeAt - a.madeAt)
    .slice(0, MAX_RECENT);

  const library = { votes, liked, disliked, saved, recent };
  const before = countLibrary(current);
  const after = countLibrary(library);
  return {
    library,
    added: {
      liked: after.liked - before.liked,
      disliked: after.disliked - before.disliked,
      saved: after.saved - before.saved,
      updated,
    },
  };
}
