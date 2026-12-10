import { describe, expect, it } from "vitest";
import { backupFileName, makeBackup, mergeLibrary, readBackup, type LibraryData, type SongInfo } from "./libraryBackup";

function song(id: number, title = `Song ${id}`): SongInfo {
  return {
    id,
    title,
    artist: "Radiohead",
    album: "OK Computer",
    artworkUrl: "https://cdn.example/cover.jpg",
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 229,
    explicit: false,
  };
}

const empty: LibraryData = { votes: {}, liked: {}, disliked: {}, saved: {}, recent: [] };

const library: LibraryData = {
  votes: { 1: "like", 2: "dislike" },
  liked: { 1: { ...song(1), likedAt: 100 } },
  disliked: { 2: { ...song(2), dislikedAt: 200 } },
  saved: { abc: { id: "abc", title: "rainy sunday", basedOn: "15 listener playlists", songs: [song(3)], savedAt: 1, updatedAt: 5 } },
  recent: [{ href: "/vibe?v=rainy%20sunday", title: "rainy sunday", madeAt: 300 }],
};

describe("makeBackup and readBackup", () => {
  it("reads back exactly what was backed up", () => {
    expect(readBackup(makeBackup(library, new Date(2026, 11, 8)))).toEqual(library);
  });

  it("names the file by the day it was made", () => {
    expect(backupFileName(new Date(2026, 11, 8, 23, 30))).toBe("viber-library-2026-12-08.json");
  });

  it("refuses anything that isn't a Viber backup", () => {
    expect(readBackup("Title,Artist,Album\r\nDreams,Fleetwood Mac,Rumours")).toBeNull();
    expect(readBackup(JSON.stringify({ liked: library.liked }))).toBeNull();
    expect(readBackup(JSON.stringify({ app: "viber-library", version: 99 }))).toBeNull();
  });

  it("drops links that could run a script or leave the site, and broken entries", () => {
    const tampered = JSON.parse(makeBackup(library, new Date()));
    tampered.liked[1].deezerUrl = "javascript:alert(1)";
    tampered.liked[1].artworkUrl = "http://not-secure.example/cover.jpg";
    tampered.liked[7] = { id: "seven", title: "No id" };
    tampered.recent.push({ href: "https://evil.example", title: "Leave", madeAt: 1 });
    tampered.recent.push({ href: "//evil.example", title: "Leave too", madeAt: 1 });
    tampered.votes["abc"] = "like";
    tampered.votes[3] = "love";

    const read = readBackup(JSON.stringify(tampered))!;

    expect(read.liked[1].deezerUrl).toBe("https://www.deezer.com/track/1");
    expect(read.liked[1].artworkUrl).toBeNull();
    expect(Object.keys(read.liked)).toEqual(["1"]);
    expect(read.recent).toEqual(library.recent);
    expect(read.votes).toEqual(library.votes);
  });
});

describe("mergeLibrary", () => {
  it("adds a backup to an empty browser and counts what it added", () => {
    const { library: merged, added } = mergeLibrary(empty, library);
    expect(merged).toEqual(library);
    expect(added).toEqual({ liked: 1, disliked: 1, saved: 1, updated: 0 });
  });

  it("never removes anything already here, and keeps this browser's vote on a song in both", () => {
    const here: LibraryData = {
      ...empty,
      votes: { 1: "dislike", 9: "like" },
      disliked: { 1: { ...song(1), dislikedAt: 50 } },
      liked: { 9: { ...song(9), likedAt: 60 } },
    };

    const { library: merged, added } = mergeLibrary(here, library);

    expect(merged.votes[1]).toBe("dislike");
    expect(merged.liked[1]).toBeUndefined();
    expect(merged.liked[9]).toBeDefined();
    expect(merged.disliked[2]).toBeDefined();
    expect(added.liked).toBe(0);
  });

  it("keeps the newer copy of a saved playlist that's in both", () => {
    const older = { ...library.saved.abc, title: "old name", updatedAt: 2 };
    const newer = { ...library.saved.abc, title: "new name", updatedAt: 9 };

    expect(mergeLibrary({ ...empty, saved: { abc: older } }, { ...empty, saved: { abc: newer } })).toMatchObject({
      library: { saved: { abc: { title: "new name" } } },
      added: { saved: 0, updated: 1 },
    });
    expect(mergeLibrary({ ...empty, saved: { abc: newer } }, { ...empty, saved: { abc: older } })).toMatchObject({
      library: { saved: { abc: { title: "new name" } } },
      added: { saved: 0, updated: 0 },
    });
  });

  it("finds nothing new when a backup is restored twice", () => {
    const once = mergeLibrary(empty, library).library;
    expect(mergeLibrary(once, library).added).toEqual({ liked: 0, disliked: 0, saved: 0, updated: 0 });
  });
});
