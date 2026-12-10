import { describe, expect, it } from "vitest";
import { moveSong, withoutSong, withSongAt } from "./editPlaylist";

const songs = [{ id: 1 }, { id: 2 }, { id: 3 }];
const ids = (list: { id: number }[]) => list.map((song) => song.id);

describe("moveSong", () => {
  it("swaps a song with its neighbour", () => {
    expect(ids(moveSong(songs, 1, -1))).toEqual([2, 1, 3]);
    expect(ids(moveSong(songs, 1, 1))).toEqual([1, 3, 2]);
  });

  it("leaves the list alone at either end, and doesn't change the original", () => {
    expect(moveSong(songs, 0, -1)).toBe(songs);
    expect(moveSong(songs, 2, 1)).toBe(songs);
    moveSong(songs, 0, 1);
    expect(ids(songs)).toEqual([1, 2, 3]);
  });
});

describe("removing and putting back a song", () => {
  it("takes a song out and Undo puts it back in the same place", () => {
    const shorter = withoutSong(songs, 2);
    expect(ids(shorter)).toEqual([1, 3]);
    expect(ids(withSongAt(shorter, { id: 2 }, 1))).toEqual([1, 2, 3]);
  });

  it("puts it at the end if the list got shorter, and never twice", () => {
    expect(ids(withSongAt([{ id: 1 }], { id: 3 }, 2))).toEqual([1, 3]);
    expect(withSongAt(songs, { id: 2 }, 0)).toBe(songs);
  });
});
