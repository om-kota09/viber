import { describe, expect, it } from "vitest";
import { keepPins, keptPinsMessage } from "./keepPins";
import type { RecommendedTrack, VibePlaylist } from "./recommend";

const song = (id: number) => ({ id, title: `Song ${id}` }) as RecommendedTrack;
const ids = (songs: RecommendedTrack[]) => songs.map((track) => track.id);

function playlistOf(tracks: number[], reserve: number[]): VibePlaylist {
  return {
    vibe: "late night drive",
    sourcePlaylistCount: 3,
    basedOn: "3 listener playlists",
    tracks: tracks.map(song),
    reserve: reserve.map(song),
    tuned: true,
  };
}

describe("keepPins", () => {
  it("keeps pins on songs still on screen and leaves the playlist as it is", () => {
    const playlist = playlistOf([1, 2, 3], [4]);
    const { playlist: next, kept } = keepPins(playlist, new Set([2, 9]));
    expect(next).toBe(playlist);
    expect([...kept]).toEqual([2]);
  });

  it("brings pinned songs from the reserve on screen in place of the lowest unpinned ones", () => {
    const { playlist: next, kept } = keepPins(playlistOf([1, 2, 3, 4], [5, 6, 7]), new Set([4, 6, 7, 8]));
    // Song 4 is pinned, so 3 and 2 make way for 6 and 7, and go to the front of the reserve.
    expect(ids(next.tracks)).toEqual([1, 6, 7, 4]);
    expect(ids(next.reserve)).toEqual([2, 3, 5]);
    expect([...kept].sort()).toEqual([4, 6, 7]);
  });
});

describe("keptPinsMessage", () => {
  it("counts the pins kept and the ones that no longer fit", () => {
    expect(keptPinsMessage(2, 3)).toBe("Kept 2 of your 3 pins; 1 no longer fits your settings.");
    expect(keptPinsMessage(1, 3)).toBe("Kept 1 of your 3 pins; 2 no longer fit your settings.");
    expect(keptPinsMessage(3, 3)).toBe("Kept all 3 of your pins.");
    expect(keptPinsMessage(0, 1)).toBe("Your pinned song no longer fits your settings.");
  });
});
