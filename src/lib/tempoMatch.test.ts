import { describe, expect, it } from "vitest";
import type { RecommendedTrack, VibePlaylist } from "./recommend";
import { matchesTempo, matchTempo, parseTempo, RUNNING_BPM } from "./tempoMatch";

describe("parseTempo", () => {
  it("reads ways of asking for a tempo", () => {
    const cases: [string, number][] = [
      ["160 bpm", 160],
      ["160bpm", 160],
      ["around 128 BPM", 128],
      ["running at 170 bpm", 170],
      ["for running at 165", 165],
      ["tempo 120", 120],
      ["150 beats per minute", 150],
      ["175 bpm for running", 175],
      ["for running", RUNNING_BPM],
      ["songs for running please", RUNNING_BPM],
    ];
    for (const [text, bpm] of cases) expect(parseTempo(text), text).toBe(bpm);
  });

  it("leaves other words and impossible tempos alone", () => {
    for (const text of ["more upbeat", "keep the first 5", "only 2000s", "no rap", "500 bpm", "10 bpm", "running up that hill"]) {
      expect(parseTempo(text), text).toBeNull();
    }
  });
});

describe("matchesTempo", () => {
  it("counts songs near the target, or at half or double time", () => {
    expect(matchesTempo(165, 160)).toBe(true);
    expect(matchesTempo(82, 160)).toBe(true);
    expect(matchesTempo(120, 160)).toBe(false);
    expect(matchesTempo(170, 160)).toBe(false);
  });
});

function song(id: number): RecommendedTrack {
  return {
    id,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    album: "",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: "",
    durationSeconds: 200,
    explicit: false,
    playlistHits: 1,
    fitScore: 0.5,
    fitLabel: "Exploratory pick",
    reason: "",
  };
}

const playlist: VibePlaylist = {
  vibe: "run",
  sourcePlaylistCount: 1,
  basedOn: "1 listener playlist",
  tracks: [song(1), song(2), song(3), song(4)],
  reserve: [song(5), song(6), song(7)],
  tuned: false,
};
const ids = (tracks: RecommendedTrack[]) => tracks.map((track) => track.id);

describe("matchTempo", () => {
  it("keeps matching songs in place and swaps the rest for matching spares", () => {
    // 1 and 3 match 160; 2 is too slow; 4 is unknown; spare 5 is off, 6 and 7 match.
    const tempos = new Map([
      [1, 161],
      [2, 120],
      [3, 81],
      [5, 100],
      [6, 158],
      [7, 164],
    ]);
    const { playlist: next, swappedOut, stillOff } = matchTempo(playlist, tempos, 160);
    expect(ids(next.tracks)).toEqual([1, 6, 3, 7]);
    expect(ids(swappedOut)).toEqual([2, 4]);
    expect(stillOff).toBe(0);
    expect(ids(next.reserve)).toEqual([5, 2, 4]);
  });

  it("leaves songs in place, and counts them, when matching spares run out", () => {
    const tempos = new Map([
      [1, 160],
      [6, 160],
    ]);
    const { playlist: next, stillOff } = matchTempo(playlist, tempos, 160);
    expect(ids(next.tracks)).toEqual([1, 6, 3, 4]);
    expect(stillOff).toBe(2);
  });

  it("keeps pinned songs whatever their tempo", () => {
    const tempos = new Map([[7, 160]]);
    const { playlist: next } = matchTempo(playlist, tempos, 160, new Set([1, 2, 3]));
    expect(ids(next.tracks)).toEqual([1, 2, 3, 7]);
  });

  it("changes nothing when nothing can be swapped", () => {
    const result = matchTempo(playlist, new Map(), 160);
    expect(result.playlist).toBe(playlist);
    expect(result.stillOff).toBe(4);
  });
});
