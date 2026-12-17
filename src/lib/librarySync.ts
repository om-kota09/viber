// Optional sign-in sync: how a listener's liked and disliked songs and saved playlists are kept
// in their account (Supabase Postgres, see supabase/migrations) as well as in the browser, and how
// the two copies are merged. Pure functions only; the browser side is in
// src/app/_components/accountSync.ts.
//
// The rules:
// - A song is liked, disliked or neither. When the browser and the account disagree, the latest
//   like or dislike wins; a song only one side has is kept (a union).
// - A saved playlist is matched by its id; the copy with the later updatedAt wins.
// - A change made in this browser that hasn't reached the account yet ("pending") wins outright,
//   including removing a song or playlist, so an un-like isn't undone by the account's old copy.
// - Rows read from the account are checked like a backup file is, and anything that doesn't fit
//   the account's tables is left in the browser rather than sent.

import {
  isTime,
  readSaved,
  readSong,
  type DislikedSong,
  type LikedSong,
  type SavedPlaylist,
  type SongInfo,
} from "./libraryBackup";

/** The tables a signed-in library lives in. */
export const LIKED_TABLE = "viber_liked_songs";
export const DISLIKED_TABLE = "viber_disliked_songs";
export const SAVED_TABLE = "viber_saved_playlists";

/** The most rows of each kind an account keeps (the database refuses more). */
export const MAX_SYNCED_SONGS = 5000;
export const MAX_SYNCED_PLAYLISTS = 500;
/** The most songs one saved playlist can have in the account. */
export const MAX_SYNCED_PLAYLIST_SONGS = 500;
const MAX_DURATION_SECONDS = 86_400;

/** The synced parts of a library: what an account keeps. */
export interface SyncedLibrary {
  liked: Record<number, LikedSong>;
  disliked: Record<number, DislikedSong>;
  saved: Record<string, SavedPlaylist>;
}

/** Changes made in this browser that the account hasn't confirmed yet. */
export interface PendingChanges {
  songs: number[];
  saved: string[];
}

interface SongRow {
  song_id: number;
  title: string;
  artist: string;
  album: string;
  artwork_url: string | null;
  preview_url: string | null;
  deezer_url: string;
  duration_seconds: number;
  explicit: boolean;
}

export interface LikedRow extends SongRow {
  liked_at: string;
}

export interface DislikedRow extends SongRow {
  disliked_at: string;
}

export interface SavedRow {
  playlist_id: string;
  title: string;
  based_on: string;
  songs: SongInfo[];
  saved_at: string;
  edited_at: string;
}

/** An app time (milliseconds since 1970) as the database's timestamp text, or null if it can't be one. */
function toTimestamp(ms: number): string | null {
  if (!isTime(ms) || ms > 8.64e15) return null;
  return new Date(ms).toISOString();
}

/** A database timestamp back in milliseconds, or null when it isn't one. */
function fromTimestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return isTime(ms) ? ms : null;
}

/** A song as the account stores it, or null when it wouldn't fit the table's checks. */
function toSongRow(value: unknown): SongRow | null {
  const song = readSong(value);
  if (!song || song.durationSeconds > MAX_DURATION_SECONDS) return null;
  return {
    song_id: song.id,
    title: song.title,
    artist: song.artist,
    album: song.album,
    artwork_url: song.artworkUrl,
    preview_url: song.previewUrl,
    deezer_url: song.deezerUrl,
    duration_seconds: song.durationSeconds,
    explicit: song.explicit,
  };
}

function fromSongRow(row: unknown): SongInfo | null {
  if (typeof row !== "object" || row === null) return null;
  const value = row as Record<string, unknown>;
  return readSong({
    id: value.song_id,
    title: value.title,
    artist: value.artist,
    album: value.album,
    artworkUrl: value.artwork_url,
    previewUrl: value.preview_url,
    deezerUrl: value.deezer_url,
    durationSeconds: value.duration_seconds,
    explicit: value.explicit,
  });
}

export function toLikedRow(song: LikedSong): LikedRow | null {
  const row = toSongRow(song);
  const likedAt = toTimestamp(song.likedAt);
  return row && likedAt ? { ...row, liked_at: likedAt } : null;
}

export function toDislikedRow(song: DislikedSong): DislikedRow | null {
  const row = toSongRow(song);
  const dislikedAt = toTimestamp(song.dislikedAt);
  return row && dislikedAt ? { ...row, disliked_at: dislikedAt } : null;
}

export function toSavedRow(playlist: SavedPlaylist): SavedRow | null {
  const checked = readSaved(playlist);
  if (!checked || checked.songs.length > MAX_SYNCED_PLAYLIST_SONGS) return null;
  const songs = checked.songs.map(toSongRow);
  const savedAt = toTimestamp(checked.savedAt);
  const editedAt = toTimestamp(checked.updatedAt);
  if (songs.some((song) => song === null) || !savedAt || !editedAt) return null;
  return {
    playlist_id: checked.id,
    title: checked.title,
    based_on: checked.basedOn,
    songs: checked.songs,
    saved_at: savedAt,
    edited_at: editedAt,
  };
}

export function fromLikedRow(row: unknown): LikedSong | null {
  const song = fromSongRow(row);
  const likedAt = fromTimestamp((row as Record<string, unknown> | null)?.liked_at);
  return song && likedAt !== null ? { ...song, likedAt } : null;
}

export function fromDislikedRow(row: unknown): DislikedSong | null {
  const song = fromSongRow(row);
  const dislikedAt = fromTimestamp((row as Record<string, unknown> | null)?.disliked_at);
  return song && dislikedAt !== null ? { ...song, dislikedAt } : null;
}

export function fromSavedRow(row: unknown): SavedPlaylist | null {
  if (typeof row !== "object" || row === null) return null;
  const value = row as Record<string, unknown>;
  return readSaved({
    id: value.playlist_id,
    title: value.title,
    basedOn: value.based_on,
    songs: value.songs,
    savedAt: fromTimestamp(value.saved_at),
    updatedAt: fromTimestamp(value.edited_at),
  });
}

/** Rows read from the account, as a library; rows that don't check out are left out. */
export function libraryFromRows(rows: { liked: unknown[]; disliked: unknown[]; saved: unknown[] }): SyncedLibrary {
  const library: SyncedLibrary = { liked: {}, disliked: {}, saved: {} };
  for (const row of rows.liked) {
    const song = fromLikedRow(row);
    if (song) library.liked[song.id] = song;
  }
  for (const row of rows.disliked) {
    const song = fromDislikedRow(row);
    if (song) library.disliked[song.id] = song;
  }
  for (const row of rows.saved) {
    const playlist = fromSavedRow(row);
    if (playlist) library.saved[playlist.id] = playlist;
  }
  return library;
}

type SongState = { kind: "like"; song: LikedSong; at: number } | { kind: "dislike"; song: DislikedSong; at: number } | null;

function songState(library: SyncedLibrary, id: number): SongState {
  const liked = library.liked[id];
  const disliked = library.disliked[id];
  const likeState: SongState = liked ? { kind: "like", song: liked, at: liked.likedAt } : null;
  const dislikeState: SongState = disliked ? { kind: "dislike", song: disliked, at: disliked.dislikedAt } : null;
  // The app never keeps a song in both; if a library somehow does, the later one counts.
  if (likeState && dislikeState) return likeState.at >= dislikeState.at ? likeState : dislikeState;
  return likeState ?? dislikeState;
}

function songIds(...libraries: SyncedLibrary[]): Set<number> {
  return new Set(
    libraries.flatMap((library) => [...Object.keys(library.liked), ...Object.keys(library.disliked)].map(Number)),
  );
}

function setSong(library: SyncedLibrary, id: number, state: SongState) {
  if (state?.kind === "like") library.liked[id] = state.song;
  if (state?.kind === "dislike") library.disliked[id] = state.song;
}

/**
 * The browser's and the account's libraries merged (see the rules at the top). `pending` lists
 * what changed in this browser since the account last confirmed it; for those the browser's
 * copy wins, gone or not.
 */
export function mergeSynced(local: SyncedLibrary, remote: SyncedLibrary, pending: PendingChanges): SyncedLibrary {
  const merged: SyncedLibrary = { liked: {}, disliked: {}, saved: {} };
  const pendingSongs = new Set(pending.songs);
  for (const id of songIds(local, remote)) {
    const here = songState(local, id);
    if (pendingSongs.has(id)) {
      setSong(merged, id, here);
      continue;
    }
    const there = songState(remote, id);
    // The latest action wins; on a tie the account's copy does, since it's what every device sees.
    setSong(merged, id, here && (!there || here.at > there.at) ? here : there);
  }

  const pendingSaved = new Set(pending.saved);
  for (const id of new Set([...Object.keys(local.saved), ...Object.keys(remote.saved)])) {
    const here = local.saved[id];
    const there = remote.saved[id];
    const winner = pendingSaved.has(id) ? here : here && (!there || here.updatedAt > there.updatedAt) ? here : there;
    if (winner) merged.saved[id] = winner;
  }
  return merged;
}

/** What to send so the account matches `target`. */
export interface SyncPush {
  likedUpserts: LikedRow[];
  likedDeletes: number[];
  dislikedUpserts: DislikedRow[];
  dislikedDeletes: number[];
  savedUpserts: SavedRow[];
  savedDeletes: string[];
}

export function isEmptyPush(push: SyncPush): boolean {
  return Object.values(push).every((list: unknown[]) => list.length === 0);
}

function sameRow(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The upserts and deletes that make the account (`remote`) match `target`, for every song and
 * playlist, or only those in `only`. Songs and playlists that wouldn't fit the account's tables
 * aren't sent; they stay in the browser.
 */
export function changesToPush(
  target: SyncedLibrary,
  remote: SyncedLibrary,
  only?: { songs: Iterable<number>; saved: Iterable<string> },
): SyncPush {
  const push: SyncPush = {
    likedUpserts: [],
    likedDeletes: [],
    dislikedUpserts: [],
    dislikedDeletes: [],
    savedUpserts: [],
    savedDeletes: [],
  };
  const ids = only ? new Set(only.songs) : songIds(target, remote);
  for (const id of ids) {
    const want = songState(target, id);
    const liked = want?.kind === "like" ? toLikedRow(want.song) : null;
    const disliked = want?.kind === "dislike" ? toDislikedRow(want.song) : null;
    const hasLiked = remote.liked[id];
    const hasDisliked = remote.disliked[id];
    if (liked && (!hasLiked || !sameRow(liked, toLikedRow(hasLiked)))) push.likedUpserts.push(liked);
    if (disliked && (!hasDisliked || !sameRow(disliked, toDislikedRow(hasDisliked)))) push.dislikedUpserts.push(disliked);
    // A song that can't be sent as it is now keeps the account's copy rather than losing it.
    if (hasLiked && want?.kind !== "like" && (want === null || disliked)) push.likedDeletes.push(id);
    if (hasDisliked && want?.kind !== "dislike" && (want === null || liked)) push.dislikedDeletes.push(id);
  }

  const playlistIds = only ? new Set(only.saved) : new Set([...Object.keys(target.saved), ...Object.keys(remote.saved)]);
  for (const id of playlistIds) {
    const want = target.saved[id];
    const has = remote.saved[id];
    if (want) {
      const row = toSavedRow(want);
      if (row && (!has || !sameRow(row, toSavedRow(has)))) push.savedUpserts.push(row);
    } else if (has) {
      push.savedDeletes.push(id);
    }
  }
  return push;
}

/** `remote` after `push` was accepted: what the account holds now. */
export function applyPush(remote: SyncedLibrary, push: SyncPush): SyncedLibrary {
  const next: SyncedLibrary = { liked: { ...remote.liked }, disliked: { ...remote.disliked }, saved: { ...remote.saved } };
  for (const id of push.likedDeletes) delete next.liked[id];
  for (const id of push.dislikedDeletes) delete next.disliked[id];
  for (const id of push.savedDeletes) delete next.saved[id];
  for (const row of push.likedUpserts) {
    const song = fromLikedRow(row);
    if (song) next.liked[song.id] = song;
  }
  for (const row of push.dislikedUpserts) {
    const song = fromDislikedRow(row);
    if (song) next.disliked[song.id] = song;
  }
  for (const row of push.savedUpserts) {
    const playlist = fromSavedRow(row);
    if (playlist) next.saved[playlist.id] = playlist;
  }
  return next;
}

/** The songs and playlists whose entries differ between two copies of the library (by identity). */
export function changedBetween(before: SyncedLibrary, after: SyncedLibrary): PendingChanges {
  const songs = [...songIds(before, after)].filter(
    (id) => before.liked[id] !== after.liked[id] || before.disliked[id] !== after.disliked[id],
  );
  const saved = [...new Set([...Object.keys(before.saved), ...Object.keys(after.saved)])].filter(
    (id) => before.saved[id] !== after.saved[id],
  );
  return { songs, saved };
}

/** A pending list read back from storage, or an empty one if it doesn't check out. */
export function readPending(value: unknown): PendingChanges & { userId: string | null } {
  const empty = { songs: [], saved: [], userId: null };
  if (typeof value !== "object" || value === null) return empty;
  const record = value as Record<string, unknown>;
  const songs = Array.isArray(record.songs)
    ? record.songs.filter((id): id is number => typeof id === "number" && Number.isSafeInteger(id) && id > 0)
    : [];
  const saved = Array.isArray(record.saved)
    ? record.saved.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 100)
    : [];
  return { songs, saved, userId: typeof record.userId === "string" ? record.userId : null };
}
