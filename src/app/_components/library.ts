"use client";

// What this browser remembers: its votes, liked and disliked songs, saved playlists and recent
// playlists. Kept in
// localStorage, so it stays on this device only, and shared live between every
// open page and tab through useSyncExternalStore.

import { useSyncExternalStore } from "react";
import type { Vote } from "@/lib/feedback";
import { addRecent, RECENT_STORAGE_KEY, type RecentPlaylist } from "@/lib/recent";
import { likedArtistKeys } from "@/lib/taste";
import {
  mergeLibrary,
  type DislikedSong,
  type LibraryCounts,
  type LibraryData,
  type LikedSong,
  type SavedPlaylist,
  type SongInfo,
} from "@/lib/libraryBackup";

export type { DislikedSong, LikedSong, SavedPlaylist, SongInfo } from "@/lib/libraryBackup";

interface Store<T> {
  key: string;
  read: () => T;
  /** Returns false when the browser refused to store it (it then lasts this visit only). */
  write: (value: T) => boolean;
  subscribe: (onChange: () => void) => () => void;
  empty: T;
}

// Set once this browser refuses to store something (storage full, or site data blocked), so
// messages can say a save only lasts for this visit instead of claiming it's kept.
let browserRefusedStorage = false;

/** False once this browser has refused to keep something Viber saved; it then lasts this visit only. */
export function browserKeepsSaves(): boolean {
  return !browserRefusedStorage;
}

// Told about every write this page makes to the library (not other tabs' changes), so signed-in
// sync can push it to the account. Nothing listens while sync is switched off.
const writeListeners = new Set<(key: string) => void>();

function createStore<T>(key: string, empty: T): Store<T> {
  let cachedRaw: string | null = null;
  let cachedValue = empty;
  // When storage is full or blocked, values live in memory for this visit.
  let memoryOnly = false;
  const listeners = new Set<() => void>();

  function read(): T {
    if (memoryOnly) return cachedValue;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return cachedValue;
    }
    // Same text as last time means the same object, which useSyncExternalStore needs.
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      try {
        cachedValue = raw ? (JSON.parse(raw) as T) : empty;
      } catch {
        cachedValue = empty;
      }
    }
    return cachedValue;
  }

  function write(value: T): boolean {
    cachedValue = value;
    let stored = true;
    try {
      cachedRaw = JSON.stringify(value);
      localStorage.setItem(key, cachedRaw);
    } catch {
      memoryOnly = true;
      browserRefusedStorage = true;
      stored = false;
    }
    listeners.forEach((listener) => listener());
    writeListeners.forEach((listener) => listener(key));
    return stored;
  }

  function subscribe(onChange: () => void) {
    listeners.add(onChange);
    // Another tab changing storage fires "storage" here.
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) onChange();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener("storage", onStorage);
    };
  }

  return { key, read, write, subscribe, empty };
}

// The keys keep the app's earlier name, VooBer, so likes, saves and votes
// people already made in their browsers survive the rename back to Viber.
const votesStore = createStore<Record<number, Vote>>("voober.votes", {});
const likedStore = createStore<Record<number, LikedSong>>("voober.liked", {});
// Disliked songs' details, so they can be listed and taken back (votes only keep ids).
const dislikedStore = createStore<Record<number, DislikedSong>>("voober.disliked", {});
const savedStore = createStore<Record<string, SavedPlaylist>>("voober.saved", {});
const recentStore = createStore<RecentPlaylist[]>(RECENT_STORAGE_KEY, []);
// Set when the listener turns off "Tuned to your likes" (on by default).
const tasteOffStore = createStore<boolean>("voober.taste-off", false);

/** Songs disliked (or trashed) in this browser, so new playlists can leave them out. */
export function dislikedSongIds(): Set<number> {
  const votes = votesStore.read();
  return new Set(
    Object.keys(votes)
      .map(Number)
      .filter((id) => votes[id] === "dislike"),
  );
}

function useStore<T>(store: Store<T>): T {
  // On the server (and during hydration) there is no storage yet, so it's empty.
  return useSyncExternalStore(store.subscribe, store.read, () => store.empty);
}

const subscribeToNothing = () => () => {};

/** False while the page is being rendered on the server or hydrated, true after. */
export function useHasHydrated(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}

/** Playlists made recently on this browser, newest first. */
export function useRecentPlaylists() {
  const recent = useStore(recentStore);
  return {
    recent,
    clear: () => recentStore.write([]),
    /** Puts back a list that was just cleared. */
    restore: (list: RecentPlaylist[]) => recentStore.write(list),
  };
}

/** Remembers a playlist that was just made, by the address that makes it again. */
export function rememberRecent(href: string, title: string, replaces?: string) {
  recentStore.write(addRecent(recentStore.read(), { href, title, madeAt: Date.now() }, replaces));
}

export function useLikedSongs(): LikedSong[] {
  const liked = useStore(likedStore);
  return Object.values(liked).sort((a, b) => b.likedAt - a.likedAt);
}

/**
 * Songs disliked or trashed in this browser, newest first, and how many older
 * dislikes there are (from before Viber kept their details) that can't be listed.
 */
export function useDislikedSongs(): { songs: DislikedSong[]; unlisted: number; forgetUnlisted: () => void } {
  const votes = useStore(votesStore);
  const disliked = useStore(dislikedStore);
  const unlistedIds = Object.keys(votes)
    .map(Number)
    .filter((id) => votes[id] === "dislike" && !disliked[id]);

  /** Stops leaving the unlisted ones out, in this browser only (their details are gone). */
  function forgetUnlisted() {
    const nextVotes = { ...votesStore.read() };
    for (const id of unlistedIds) delete nextVotes[id];
    votesStore.write(nextVotes);
  }

  return {
    songs: Object.values(disliked).sort((a, b) => b.dislikedAt - a.dislikedAt),
    unlisted: unlistedIds.length,
    forgetUnlisted,
  };
}

function songInfo({
  id,
  title,
  artist,
  album,
  artworkUrl,
  previewUrl,
  deezerUrl,
  durationSeconds,
  explicit,
}: SongInfo): SongInfo {
  return { id, title, artist, album, artworkUrl, previewUrl, deezerUrl, durationSeconds, explicit };
}

/** Saved playlists, newest first, and ways to save, update, delete and restore them. */
export function useSavedPlaylists() {
  const saved = useStore(savedStore);
  const playlists = Object.values(saved).sort((a, b) => b.updatedAt - a.updatedAt);

  /** Saves a playlist under `id` (a new one when null) and returns its id. Updating keeps a name the person gave it. */
  function save(id: string | null, title: string, basedOn: string, songs: SongInfo[]): string {
    const now = Date.now();
    const current = savedStore.read();
    const playlistId = id ?? crypto.randomUUID();
    const existing = current[playlistId];
    savedStore.write({
      ...current,
      [playlistId]: {
        id: playlistId,
        title: existing?.title ?? title,
        basedOn,
        songs: songs.map(songInfo),
        savedAt: existing?.savedAt ?? now,
        updatedAt: now,
      },
    });
    return playlistId;
  }

  /** The name a saved playlist is kept under now (it may have been renamed), or null if it's gone. */
  function titleOf(id: string): string | null {
    return savedStore.read()[id]?.title ?? null;
  }

  function remove(id: string) {
    const next = { ...savedStore.read() };
    delete next[id];
    savedStore.write(next);
  }

  /**
   * Renames a saved playlist; the caller passes an already-cleaned name. Returns false when the
   * browser refused to keep the new name (a nearly full storage can refuse a longer one).
   */
  function rename(id: string, title: string): boolean {
    const current = savedStore.read();
    const playlist = current[id];
    if (!playlist) return true;
    return savedStore.write({ ...current, [id]: { ...playlist, title } });
  }

  /**
   * Replaces a saved playlist's songs (after moving or removing one). Its saved date stays, so the
   * list doesn't jump while it's being edited. Returns false when the browser refused to keep it.
   */
  function setSongs(id: string, songs: SongInfo[]): boolean {
    const current = savedStore.read();
    const playlist = current[id];
    if (!playlist) return true;
    return savedStore.write({ ...current, [id]: { ...playlist, songs: songs.map(songInfo) } });
  }

  /** Puts back a playlist that was just deleted. */
  function restore(playlist: SavedPlaylist) {
    savedStore.write({ ...savedStore.read(), [playlist.id]: playlist });
  }

  return { playlists, save, titleOf, remove, restore, rename, setSongs };
}

/** A copy of `record` with `id` set to `value`, or removed when `value` is undefined. */
function withEntry<T>(record: Record<number, T>, id: number, value: T | undefined): Record<number, T> {
  const next = { ...record };
  if (value === undefined) delete next[id];
  else next[id] = value;
  return next;
}

/** This browser's votes, and a way to change one that also tells the server and updates liked songs. */
export function useVotes() {
  const votes = useStore(votesStore);

  /** Returns null when saved; otherwise undoes the change and returns a message saying why. */
  async function setVote(song: SongInfo, to: Vote | null): Promise<string | null> {
    const previousVotes = votesStore.read();
    const previousLiked = likedStore.read();
    const previousDisliked = dislikedStore.read();
    const from = previousVotes[song.id] ?? null;
    if (from === to) return null;

    const nextVotes = { ...previousVotes };
    if (to) nextVotes[song.id] = to;
    else delete nextVotes[song.id];
    const nextLiked = { ...previousLiked };
    if (to === "like") {
      nextLiked[song.id] = { ...songInfo(song), likedAt: Date.now() };
    } else {
      delete nextLiked[song.id];
    }
    const nextDisliked = { ...previousDisliked };
    if (to === "dislike") {
      nextDisliked[song.id] = { ...songInfo(song), dislikedAt: Date.now() };
    } else {
      delete nextDisliked[song.id];
    }
    votesStore.write(nextVotes);
    likedStore.write(nextLiked);
    dislikedStore.write(nextDisliked);

    // Puts back only this song's vote: votes on other songs may have changed while this one was
    // on its way, and they stay as they are.
    function undo() {
      votesStore.write(withEntry(votesStore.read(), song.id, previousVotes[song.id]));
      likedStore.write(withEntry(likedStore.read(), song.id, previousLiked[song.id]));
      dislikedStore.write(withEntry(dislikedStore.read(), song.id, previousDisliked[song.id]));
    }

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackId: song.id, artist: song.artist, from, to }),
      });
      if (response.ok) return null;
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      undo();
      return body.error ?? "Couldn't save that vote. Try again.";
    } catch {
      undo();
      return "Couldn't save that vote. Check your connection and try again.";
    }
  }

  return { votes, setVote };
}

/**
 * True once the browser's library is known to hold nothing a backup would keep: no liked,
 * disliked or saved songs. False on the server and while hydrating, when it isn't known yet.
 */
export function useLibraryIsEmpty(): boolean {
  const hydrated = useHasHydrated();
  const liked = useStore(likedStore);
  const disliked = useStore(dislikedStore);
  const saved = useStore(savedStore);
  return hydrated && [liked, disliked, saved].every((part) => Object.keys(part).length === 0);
}

/** Everything this browser keeps for Viber, for a backup file. */
export function readLibrary(): LibraryData {
  return {
    votes: votesStore.read(),
    liked: likedStore.read(),
    disliked: dislikedStore.read(),
    saved: savedStore.read(),
    recent: recentStore.read(),
  };
}

/**
 * Adds a backup's library to this browser's (nothing here is removed) and says what was new.
 * `kept` is false when the browser refused to store it, so it lasts this visit only.
 */
export function restoreLibrary(backup: LibraryData): { added: LibraryCounts & { updated: number }; kept: boolean } {
  const { library, added } = mergeLibrary(readLibrary(), backup);
  const kept = [
    votesStore.write(library.votes),
    likedStore.write(library.liked),
    dislikedStore.write(library.disliked),
    savedStore.write(library.saved),
    recentStore.write(library.recent),
  ].every(Boolean);
  return { added, kept };
}

/** The artists of this browser's liked songs, for "Tuned to your likes"; empty when it's turned off. */
export function tasteArtists(): Set<string> {
  return tasteOffStore.read() ? new Set() : likedArtistKeys(Object.values(likedStore.read()));
}

/** Whether "Tuned to your likes" is on, the artists it lifts, and a way to switch it. */
export function useTaste() {
  const off = useStore(tasteOffStore);
  const liked = useStore(likedStore);
  return {
    on: !off,
    artists: likedArtistKeys(Object.values(liked)),
    setOn: (on: boolean) => tasteOffStore.write(!on),
  };
}

/** The parts of the library that signed-in sync keeps in the account. */
export interface SyncedParts {
  liked: Record<number, LikedSong>;
  disliked: Record<number, DislikedSong>;
  saved: Record<string, SavedPlaylist>;
}

/** This browser's liked and disliked songs and saved playlists, as they are now. */
export function readSyncedParts(): SyncedParts {
  return { liked: likedStore.read(), disliked: dislikedStore.read(), saved: savedStore.read() };
}

/**
 * Calls `listener` after this page changes liked or disliked songs or saved playlists (another
 * tab's changes are that tab's to sync). Returns a way to stop.
 */
export function onSyncedPartsWritten(listener: () => void): () => void {
  const keys = new Set([likedStore.key, dislikedStore.key, savedStore.key]);
  const onWrite = (key: string) => {
    if (keys.has(key)) listener();
  };
  writeListeners.add(onWrite);
  return () => {
    writeListeners.delete(onWrite);
  };
}

/**
 * Replaces this browser's liked and disliked songs and saved playlists with `parts` (a merge with
 * the account), and sets the votes of the songs that changed to match. Other votes stay as they
 * are. Returns false when the browser refused to store it (it then lasts this visit only).
 */
export function writeSyncedParts(parts: SyncedParts): boolean {
  const before = readSyncedParts();
  const touched = new Set(
    [before.liked, before.disliked, parts.liked, parts.disliked].flatMap((part) => Object.keys(part).map(Number)),
  );
  const votes = { ...votesStore.read() };
  let votesChanged = false;
  for (const id of touched) {
    const vote: Vote | undefined = parts.liked[id] ? "like" : parts.disliked[id] ? "dislike" : undefined;
    // A dislike from before Viber kept details has no entry in either part; it stays.
    if (!vote && !before.liked[id] && !before.disliked[id]) continue;
    if (votes[id] === vote) continue;
    if (vote) votes[id] = vote;
    else delete votes[id];
    votesChanged = true;
  }
  return [
    votesChanged ? votesStore.write(votes) : true,
    likedStore.write(parts.liked),
    dislikedStore.write(parts.disliked),
    savedStore.write(parts.saved),
  ].every(Boolean);
}
