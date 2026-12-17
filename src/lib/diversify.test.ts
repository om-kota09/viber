import { describe, expect, it } from "vitest";
import type { DeezerTrack } from "./deezer";
import { diversify, songSimilarity, type SongTraits } from "./diversify";
import type { SongFeel } from "./feelings";
import { pickTracks, type Candidate } from "./recommend";
import { NO_TUNING } from "./tune";

function song(name: string, relevance: number, traits: Partial<SongTraits> = {}) {
  return { name, relevance, traits: { artist: name, album: `${name} album`, ...traits } };
}
type Song = ReturnType<typeof song>;

const byRelevance = (item: Song) => item.relevance;
const alike = (a: Song, b: Song) => songSimilarity(a.traits, b.traits);
const names = (songs: { name: string }[]) => songs.map(({ name }) => name);

const brooding: SongFeel = { energy: 0.9, valence: 0.2, danceability: 0.3 };
const broodingAgain: SongFeel = { energy: 0.9, valence: 0.21, danceability: 0.31 };
const joyful: SongFeel = { energy: 0.9, valence: 0.9, danceability: 0.9 };

describe("songSimilarity", () => {
  it("counts the same album as identical and the same artist as very alike", () => {
    expect(songSimilarity({ artist: "M83", album: "Hurry Up", albumId: 1 }, { artist: "m83", album: "x", albumId: 1 })).toBe(1);
    expect(songSimilarity({ artist: "M83", album: "Hurry Up" }, { artist: "M83 ", album: "hurry up" })).toBe(1);
    expect(songSimilarity({ artist: "M83", album: "A" }, { artist: "M83", album: "B" })).toBe(0.9);
  });

  it("goes by sound and age when known, and calls unknown songs halfway alike", () => {
    expect(songSimilarity({ artist: "A", album: "a" }, { artist: "B", album: "b" })).toBe(0.5);
    const close = songSimilarity({ artist: "A", album: "a", feel: brooding }, { artist: "B", album: "b", feel: broodingAgain });
    const far = songSimilarity({ artist: "A", album: "a", feel: brooding }, { artist: "B", album: "b", feel: joyful });
    expect(close).toBeGreaterThan(0.98);
    expect(far).toBeLessThan(0.5);
    expect(songSimilarity({ artist: "A", album: "a", year: 1985 }, { artist: "B", album: "b", year: 2015 })).toBe(0);
  });
});

describe("diversify", () => {
  const songs = [
    song("first", 0.97, { feel: brooding }),
    song("near copy of first", 0.96, { feel: broodingAgain }),
    song("different", 0.95, { feel: joyful }),
  ];

  it("picks a song that sounds different over a near-copy of a slightly better fit", () => {
    expect(names(diversify(songs, 3, byRelevance, alike))).toEqual(["first", "different", "near copy of first"]);
  });

  it("gives back the plain ranking when lambda is 1", () => {
    const ranked = [song("a", 0.9), song("b", 0.9, { artist: "a" }), song("c", 0.7), song("d", 0.2)];
    expect(names(diversify(songs, 3, byRelevance, alike, 1))).toEqual(names(songs));
    expect(names(diversify(ranked, 4, byRelevance, alike, 1))).toEqual(["a", "b", "c", "d"]);
  });

  it("never lets variety overturn a much better fit", () => {
    const ranked = [song("great", 0.95, { feel: brooding }), song("copy", 0.9, { feel: brooding }), song("weak", 0.4, { feel: joyful })];
    expect(names(diversify(ranked, 3, byRelevance, alike))).toEqual(["great", "copy", "weak"]);
  });

  it("leaves the songs after the first `count` in their ranked order, as backups", () => {
    const ranked = [song("a", 0.9), song("b", 0.8), song("c", 0.7), song("d", 0.6)];
    expect(names(diversify(ranked, 1, byRelevance, alike))).toEqual(["a", "b", "c", "d"]);
    expect(diversify([], 12, byRelevance, alike)).toEqual([]);
  });
});

function deezerTrack(id: number, artist: string, isrc?: string): DeezerTrack {
  return {
    id,
    title: `Song ${id}`,
    duration: 200,
    rank: 1000,
    link: `https://www.deezer.com/track/${id}`,
    artist: { name: artist },
    album: { id, title: `Album ${id}` },
    ...(isrc ? { isrc } : {}),
  };
}

function candidate(id: number, artist: string, evidence: number, isrc?: string): Candidate {
  return { track: deezerTrack(id, artist, isrc), hits: 1, evidence, reason: "test" };
}

const noDeezer = async () => {
  throw new Error("Deezer isn't needed here");
};

describe("pickTracks with variety", () => {
  it("still keeps at most two songs per artist", async () => {
    const candidates = [
      ...[1, 2, 3, 4].map((id) => candidate(id, "Kavinsky", 6 - id)),
      candidate(5, "M83", 1),
      candidate(6, "Chromatics", 0.5),
    ];
    const playlist = await pickTracks(candidates, noDeezer);
    const all = [...playlist.tracks, ...playlist.reserve];
    expect(all.filter((track) => track.artist === "Kavinsky")).toHaveLength(2);
    expect(all.map((track) => track.id).sort()).toEqual([1, 2, 5, 6]);
  });

  it("uses how songs sound, when a feeling looked it up, to skip a near-copy", async () => {
    const feels = new Map<string, SongFeel>([
      ["ISRC1", brooding],
      ["ISRC2", broodingAgain],
      ["ISRC3", joyful],
      ["ISRC4", { energy: 0.1, valence: 0.5, danceability: 0.5 }],
      ["ISRC5", { energy: 0.1, valence: 0.5, danceability: 0.5 }],
      ["ISRC6", { energy: 0.1, valence: 0.5, danceability: 0.5 }],
    ]);
    const candidates = [
      candidate(1, "A", 5, "ISRC1"),
      candidate(2, "B", 4.8, "ISRC2"),
      candidate(3, "C", 4.5, "ISRC3"),
      candidate(4, "D", 1, "ISRC4"),
      candidate(5, "E", 1, "ISRC5"),
      candidate(6, "F", 1, "ISRC6"),
    ];
    const feelLookup = async () => feels;

    const upbeat = await pickTracks(candidates, noDeezer, { tuning: { ...NO_TUNING, feeling: "upbeat" }, feelLookup });
    expect(upbeat.tracks.map((track) => track.id)).toEqual([1, 3, 2]);
    // The fit score still means only the evidence.
    expect(upbeat.tracks.map((track) => track.fitScore)).toEqual([1 - 0.5 ** 5, 1 - 0.5 ** 4.5, 1 - 0.5 ** 4.8]);

    // Without a feeling nothing is looked up, so the songs stay in order of fit.
    const plain = await pickTracks(candidates, noDeezer, { feelLookup });
    expect(plain.tracks.map((track) => track.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("keeps the turn-taking order of songs and artists playlists", async () => {
    const candidates = [candidate(1, "A", 1), candidate(2, "A", 1), candidate(3, "B", 1)].map((c, turn) => ({
      ...c,
      priority: 10 - turn,
    }));
    const playlist = await pickTracks(candidates, noDeezer);
    expect(playlist.tracks.map((track) => track.id)).toEqual([1, 2, 3]);
  });
});
