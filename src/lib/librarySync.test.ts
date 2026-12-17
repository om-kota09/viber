import { describe, expect, it } from "vitest";
import type { DislikedSong, LikedSong, SavedPlaylist, SongInfo } from "./libraryBackup";
import {
  applyPush,
  changedBetween,
  changesToPush,
  fromLikedRow,
  fromSavedRow,
  libraryFromRows,
  mergeSynced,
  readPending,
  toLikedRow,
  toSavedRow,
  type SyncedLibrary,
} from "./librarySync";

function song(id: number): SongInfo {
  return {
    id,
    title: `Song ${id}`,
    artist: "Artist",
    album: "Album",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
  };
}

const liked = (id: number, likedAt: number): LikedSong => ({ ...song(id), likedAt });
const disliked = (id: number, dislikedAt: number): DislikedSong => ({ ...song(id), dislikedAt });
const playlist = (id: string, title: string, updatedAt: number): SavedPlaylist => ({
  id,
  title,
  basedOn: "a vibe",
  songs: [song(1), song(2)],
  savedAt: 1000,
  updatedAt,
});

function library(parts: Partial<SyncedLibrary>): SyncedLibrary {
  return { liked: {}, disliked: {}, saved: {}, ...parts };
}

const noPending = { songs: [], saved: [] };

describe("mergeSynced", () => {
  it("keeps songs and playlists that only one side has (a union)", () => {
    const local = library({ liked: { 1: liked(1, 10) }, saved: { a: playlist("a", "Here", 10) } });
    const remote = library({ disliked: { 2: disliked(2, 20) }, saved: { b: playlist("b", "There", 20) } });
    const merged = mergeSynced(local, remote, noPending);
    expect(Object.keys(merged.liked)).toEqual(["1"]);
    expect(Object.keys(merged.disliked)).toEqual(["2"]);
    expect(Object.keys(merged.saved).sort()).toEqual(["a", "b"]);
  });

  it("keeps the latest action for the same song, whichever side it's on", () => {
    const local = library({ liked: { 1: liked(1, 50) }, disliked: { 2: disliked(2, 10) } });
    const remote = library({ disliked: { 1: disliked(1, 40) }, liked: { 2: liked(2, 30) } });
    const merged = mergeSynced(local, remote, noPending);
    expect(merged.liked[1]?.likedAt).toBe(50);
    expect(merged.disliked[1]).toBeUndefined();
    expect(merged.liked[2]?.likedAt).toBe(30);
    expect(merged.disliked[2]).toBeUndefined();
  });

  it("keeps the newer copy of a saved playlist by its id", () => {
    const local = library({ saved: { a: playlist("a", "Old name", 10), b: playlist("b", "Newer here", 90) } });
    const remote = library({ saved: { a: playlist("a", "New name", 20), b: playlist("b", "Older there", 80) } });
    const merged = mergeSynced(local, remote, noPending);
    expect(merged.saved.a?.title).toBe("New name");
    expect(merged.saved.b?.title).toBe("Newer here");
  });

  it("lets a change this browser hasn't sent yet win, even a removal", () => {
    const local = library({});
    const remote = library({ liked: { 1: liked(1, 99) }, saved: { a: playlist("a", "Deleted here", 99) } });
    const merged = mergeSynced(local, remote, { songs: [1], saved: ["a"] });
    expect(merged.liked[1]).toBeUndefined();
    expect(merged.saved.a).toBeUndefined();
  });
});

describe("changesToPush", () => {
  it("sends only what the account doesn't have yet, and moves a song from liked to disliked", () => {
    const remote = library({ liked: { 1: liked(1, 10), 3: liked(3, 10) }, saved: { a: playlist("a", "Same", 10) } });
    const target = library({
      liked: { 3: liked(3, 10), 4: liked(4, 20) },
      disliked: { 1: disliked(1, 30) },
      saved: { a: playlist("a", "Same", 10) },
    });
    const push = changesToPush(target, remote);
    expect(push.likedUpserts.map((row) => row.song_id)).toEqual([4]);
    expect(push.dislikedUpserts.map((row) => row.song_id)).toEqual([1]);
    expect(push.likedDeletes).toEqual([1]);
    expect(push.savedUpserts).toEqual([]);
    expect(push.savedDeletes).toEqual([]);
    expect(applyPush(remote, push)).toEqual(target);
  });

  it("keeps a song that wouldn't fit the account in the browser rather than sending it", () => {
    const tooLong = { ...liked(5, 10), durationSeconds: 100_000 };
    const push = changesToPush(library({ liked: { 5: tooLong } }), library({}));
    expect(push.likedUpserts).toEqual([]);
  });
});

describe("rows", () => {
  it("turns songs and playlists into rows and back without changing them", () => {
    const song = liked(7, Date.UTC(2026, 11, 16, 10, 0, 0, 123));
    expect(fromLikedRow(toLikedRow(song))).toEqual(song);
    const saved = playlist("p", "Rainy Sunday", Date.UTC(2026, 0, 1));
    expect(fromSavedRow(toSavedRow(saved))).toEqual(saved);
  });

  it("leaves out rows from the account that don't check out", () => {
    const library = libraryFromRows({
      liked: [{ ...toLikedRow(liked(1, 10)), deezer_url: "javascript:alert(1)", song_id: -1 }, toLikedRow(liked(2, 10))],
      disliked: [{ nonsense: true }],
      saved: [{ ...toSavedRow(playlist("x", "Fine", 1)), songs: [] }],
    });
    expect(Object.keys(library.liked)).toEqual(["2"]);
    expect(library.disliked).toEqual({});
    expect(library.saved).toEqual({});
  });
});

describe("changedBetween and readPending", () => {
  it("finds the songs and playlists a write changed", () => {
    const kept = liked(1, 10);
    const before = library({ liked: { 1: kept, 2: liked(2, 10) }, saved: { a: playlist("a", "A", 1) } });
    const after = library({ liked: { 1: kept }, disliked: { 2: disliked(2, 20) }, saved: {} });
    expect(changedBetween(before, after)).toEqual({ songs: [2], saved: ["a"] });
  });

  it("reads back only valid pending entries", () => {
    expect(readPending({ userId: "u", songs: [1, -2, "3"], saved: ["a", 4] })).toEqual({
      userId: "u",
      songs: [1],
      saved: ["a"],
    });
    expect(readPending("garbage")).toEqual({ userId: null, songs: [], saved: [] });
  });
});
