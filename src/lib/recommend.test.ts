import { describe, expect, it } from "vitest";
import { applyVote, emptyFeedback } from "./feedback";
import {
  buildVibePlaylist,
  fitLabelFor,
  fitScoreFor,
  leaveOutDisliked,
  playlistWeight,
  validateVibe,
  type DeezerFetch,
  type RecommendedTrack,
  type VibePlaylist,
} from "./recommend";

function track(id: number, title: string, artist: string, rank = 1000) {
  return {
    id,
    title,
    duration: 200,
    rank,
    preview: `https://cdnt-preview.dzcdn.net/${id}.mp3`,
    link: `https://www.deezer.com/track/${id}`,
    artist: { name: artist },
    album: { title: `${title} album`, cover_medium: `https://cdn-images.dzcdn.net/${id}.jpg` },
  };
}

/** A fake Deezer whose playlists are all named "late night drive" unless `titles` says otherwise. */
function fakeDeezer(
  playlists: Record<number, ReturnType<typeof track>[]>,
  titles: Record<number, string> = {},
): DeezerFetch {
  return async (path) => {
    if (path.startsWith("/search/playlist")) {
      return {
        data: Object.entries(playlists).map(([id, tracks]) => ({
          id: Number(id),
          title: titles[Number(id)] ?? "late night drive",
          nb_tracks: Math.max(tracks.length, 10),
        })),
      };
    }
    const id = Number(path.match(/\/playlist\/(\d+)\//)?.[1]);
    if (!(id in playlists)) throw new Error("not found");
    return { data: playlists[id] };
  };
}

const nightcall = track(1, "Nightcall", "Kavinsky");
const midnightCity = track(2, "Midnight City", "M83");
const oneOff = track(3, "Some Deep Cut", "Unknown Band", 99999);

describe("buildVibePlaylist when Deezer fails", () => {
  // Before, this made an empty playlist, and the Vibe page said "No listener playlists matched
  // “road trip”. Try fewer or more common words…" during a Deezer outage.
  it.each([
    ["time out", () => Promise.reject(new DOMException("The operation was aborted due to timeout", "TimeoutError"))],
    ["answer with an error", () => Promise.resolve({ error: { message: "Quota limit exceeded", code: 4 } })],
  ])("reports it when every listener playlist found fails to load (they %s)", async (_, failure) => {
    const found = fakeDeezer({ 10: [nightcall], 11: [nightcall] });
    const deezer: DeezerFetch = (path) => (path.startsWith("/search/") ? found(path) : failure());
    await expect(buildVibePlaylist("road trip", deezer)).rejects.toThrow("couldn't load any");
  });

  it("still makes the playlist when only some of them fail", async () => {
    const found = fakeDeezer({ 10: [nightcall, midnightCity], 11: [nightcall] });
    const deezer: DeezerFetch = (path) => (path.startsWith("/playlist/11/") ? Promise.reject(new Error("timeout")) : found(path));
    const playlist = await buildVibePlaylist("road trip", deezer);
    expect(playlist.sourcePlaylistCount).toBe(1);
    expect(playlist.tracks.map((t) => t.title)).toEqual(["Nightcall", "Midnight City"]);
  });
});

describe("buildVibePlaylist", () => {
  it("ranks songs that more vibe playlists share above one-off picks", async () => {
    const deezer = fakeDeezer({
      10: [nightcall, midnightCity, oneOff],
      11: [nightcall, midnightCity],
      12: [nightcall, track(20, "Filler A", "Filler Band A")],
      13: [nightcall, track(21, "Filler B", "Filler Band B")],
    });

    const playlist = await buildVibePlaylist("  late night drive ", deezer);

    expect(playlist.vibe).toBe("late night drive");
    expect(playlist.sourcePlaylistCount).toBe(4);
    expect(playlist.tracks.map((t) => t.title).slice(0, 3)).toEqual([
      "Nightcall",
      "Midnight City",
      "Some Deep Cut",
    ]);
    expect(playlist.tracks[0]).toMatchObject({ playlistHits: 4, fitLabel: "Strong fit" });
    expect(playlist.tracks[0].fitScore).toBeCloseTo(0.94, 2);
    expect(playlist.tracks[1]).toMatchObject({ playlistHits: 2, fitLabel: "Good fit" });
    expect(playlist.tracks[2]).toMatchObject({ playlistHits: 1, fitLabel: "Exploratory pick" });
    expect(playlist.tracks[0].reason).toBe("4 different listeners filed this under “late night drive”.");
    expect(playlist.tracks[2].reason).toContain("less obvious pick");
  });

  it("keeps a few of the listener playlists each song came from, to show as evidence", async () => {
    const deezer = fakeDeezer(
      {
        10: [nightcall, track(30, "Filler 1", "Band 1")],
        11: [nightcall, track(31, "Filler 2", "Band 2")],
        12: [nightcall, track(32, "Filler 3", "Band 3")],
        13: [nightcall, midnightCity],
      },
      { 10: "night drive 🌙", 11: "late night drive", 12: "drive", 13: "late night drive 2" },
    );

    const playlist = await buildVibePlaylist("late night drive", deezer);
    const byTitle = (title: string) => playlist.tracks.find((t) => t.title === title);

    // Four playlists have Nightcall, but only the first three are kept to show.
    expect(byTitle("Nightcall")?.sourcePlaylists).toEqual([
      { id: 10, title: "night drive 🌙", trackCount: 10 },
      { id: 11, title: "late night drive", trackCount: 10 },
      { id: 12, title: "drive", trackCount: 10 },
    ]);
    expect(byTitle("Nightcall")?.playlistHits).toBe(4);
    expect(byTitle("Midnight City")?.sourcePlaylists).toEqual([{ id: 13, title: "late night drive 2", trackCount: 10 }]);
  });

  describe("which listener playlists each song is in, for the evidence grid", () => {
    /** Forty songs spread over nine playlists, one a copy of the first, with names matching more or less of the vibe. */
    function busyDeezer(): DeezerFetch {
      const songs = Array.from({ length: 40 }, (_, i) =>
        track(100 + i, `Song ${i}`, `Artist ${i % 17}`, 1000 + ((i * 37) % 23) * 10),
      );
      const titles = [
        "late night drive",
        "night drive",
        "late night drive",
        "drive",
        "late night drive vibes",
        "Late Night Drive",
        "late nights",
        "late night drive",
      ];
      const lists = titles.map((_, p) => songs.filter((_, i) => ((i + 1) * (p + 2)) % 11 < (p % 4) + 3));
      lists.push([...lists[0]]);
      titles.push("late night drive (copy)");
      return async (path) => {
        if (path.startsWith("/search/playlist")) {
          return { data: titles.map((title, p) => ({ id: 500 + p, title, nb_tracks: 20 + p })) };
        }
        return { data: lists[Number(path.match(/\/playlist\/(\d+)\//)?.[1]) - 500] };
      };
    }

    const popcount = (bits: number) => bits.toString(2).replaceAll("0", "").length;

    it("leaves every song's fit score, label and place as they were before the grid, but for variety", async () => {
      const playlist = await buildVibePlaylist("late night drive", busyDeezer());
      // Made with the code from before sourceBits existed: [id, fitScore, fitLabel], in order. The one
      // change since is variety (diversify.ts): 103 takes the last place from 136, an equal fit by
      // Artist 2, who already has 102 in the playlist. Every fit score and label is unchanged.
      expect([...playlist.tracks, ...playlist.reserve].map((t) => [t.id, t.fitScore, t.fitLabel])).toEqual([
      [121, 0.9930398537645286, "Strong fit"],
      [132, 0.9930398537645286, "Strong fit"],
      [110, 0.9930398537645286, "Strong fit"],
      [111, 0.9116116523516815, "Strong fit"],
      [122, 0.9116116523516815, "Strong fit"],
      [133, 0.9116116523516815, "Strong fit"],
      [100, 0.9116116523516815, "Strong fit"],
      [113, 0.9007874342519875, "Strong fit"],
      [124, 0.9007874342519875, "Strong fit"],
      [135, 0.9007874342519875, "Strong fit"],
      [102, 0.9007874342519875, "Strong fit"],
      [103, 0.8596922439613284, "Strong fit"],
      [136, 0.8596922439613284, "Strong fit"],
      [114, 0.8596922439613284, "Strong fit"],
      [125, 0.8596922439613284, "Strong fit"],
      [108, 0.8425098687631408, "Good fit"],
      [126, 0.8425098687631408, "Good fit"],
      [116, 0.8425098687631408, "Good fit"],
      [137, 0.8425098687631408, "Good fit"],
      [127, 0.8425098687631408, "Good fit"],
      [104, 0.8425098687631408, "Good fit"],
      [130, 0.8425098687631408, "Good fit"],
      [115, 0.8425098687631408, "Good fit"],
      [105, 0.8425098687631408, "Good fit"],
      [134, 0.75, "Good fit"],
      [101, 0.75, "Good fit"],
      [112, 0.75, "Good fit"],
      [123, 0.75, "Good fit"],
      [129, 0.7193844879226567, "Good fit"],
      [107, 0.7193844879226567, "Good fit"],
      [131, 0.6850197375262816, "Good fit"],
      [109, 0.6850197375262816, "Good fit"],
      [106, 0.6031497370079502, "Exploratory pick"],
      [128, 0.6031497370079502, "Exploratory pick"],
      ]);
    });

    it("marks each song's playlists, one bit per source, matching its hits", async () => {
      const playlist = await buildVibePlaylist("late night drive", busyDeezer());

      expect(playlist.sourcePlaylistCount).toBe(8);
      expect(playlist.evidenceSources).toHaveLength(playlist.sourcePlaylistCount);
      expect(playlist.skippedCopies).toBe(1);
      expect(playlist.evidenceSources![0]).toEqual({ id: 500, title: "late night drive", trackCount: 20, weight: "full" });
      expect(playlist.evidenceSources![1]).toMatchObject({ title: "night drive", trackCount: 21, weight: "partial" });
      for (const song of [...playlist.tracks, ...playlist.reserve]) {
        expect(popcount(song.sourceBits!)).toBe(song.playlistHits);
      }
      // The first song is in every playlist read.
      expect(playlist.tracks[0].sourceBits).toBe(0b11111111);
    });
  });

  it("passes on each song's code from the listener playlists, so measuring it later skips Deezer", async () => {
    const coded = { ...nightcall, isrc: "FRXYZ1100001" };
    const deezer = fakeDeezer({ 10: [coded, midnightCity], 11: [coded, midnightCity] });

    const playlist = await buildVibePlaylist("late night drive", deezer);

    expect(playlist.tracks.find((t) => t.title === "Nightcall")?.isrc).toBe("FRXYZ1100001");
    expect(playlist.tracks.find((t) => t.title === "Midnight City")).not.toHaveProperty("isrc");
  });

  it("counts a remastered version as the same song and caps songs per artist", async () => {
    const deezer = fakeDeezer({
      10: [track(1, "Song A", "Same Artist"), track(2, "Song B", "Same Artist"), track(3, "Song C", "Same Artist")],
      11: [track(4, "Song A (Remastered)", "Same Artist")],
    });

    const playlist = await buildVibePlaylist("focus", deezer);

    expect(playlist.tracks).toHaveLength(2);
    expect(playlist.tracks[0]).toMatchObject({ title: "Song A", playlistHits: 2 });
  });

  it("still returns songs when one source playlist fails to load", async () => {
    const deezer = fakeDeezer({ 10: [nightcall], 11: [midnightCity] });
    const flaky: DeezerFetch = async (path) => {
      if (path.includes("/playlist/11/")) throw new Error("timeout");
      return deezer(path);
    };

    const playlist = await buildVibePlaylist("drive", flaky);

    expect(playlist.tracks.map((t) => t.title)).toEqual(["Nightcall"]);
    expect(playlist.sourcePlaylistCount).toBe(1);
  });

  it("lets everyone's likes lift a song above one that more playlists share", async () => {
    const deezer = fakeDeezer({
      10: [nightcall, midnightCity],
      11: [nightcall],
    });
    let feedback = emptyFeedback();
    feedback = applyVote(feedback, midnightCity.id, "M83", null, "like");
    feedback = applyVote(feedback, midnightCity.id, "M83", null, "like");

    const playlist = await buildVibePlaylist("drive", deezer, { feedback });

    expect(playlist.tracks.map((t) => t.title)).toEqual(["Midnight City", "Nightcall"]);
    // Votes change the order, never the fit score.
    expect(playlist.tracks[0].fitScore).toBeCloseTo(fitScoreFor(1), 5);
  });

  it("keeps up to 48 more songs in reserve, best first, for adding more and swapping", async () => {
    const many = Array.from({ length: 70 }, (_, i) => track(200 + i, `Song ${i}`, `Artist ${i}`, 1000 - i));
    const playlist = await buildVibePlaylist("drive", fakeDeezer({ 10: many }));

    expect(playlist.tracks).toHaveLength(12);
    expect(playlist.reserve).toHaveLength(48);
    expect(playlist.reserve[0].title).toBe("Song 12");
  });

  it("keeps songs past the first 12 in reserve for trash and redo", async () => {
    const many = Array.from({ length: 15 }, (_, i) => track(100 + i, `Song ${i}`, `Artist ${i}`));
    const playlist = await buildVibePlaylist("drive", fakeDeezer({ 10: many }));

    expect(playlist.tracks).toHaveLength(12);
    expect(playlist.reserve).toHaveLength(3);
  });

  it("counts playlists named for the whole vibe more than single-word matches", async () => {
    const deezer = fakeDeezer(
      { 10: [nightcall], 11: [nightcall], 12: [midnightCity], 13: [midnightCity] },
      { 10: "drive", 11: "drive", 12: "late night drive", 13: "Late Night Drive 🌙" },
    );

    const playlist = await buildVibePlaylist("late night drive", deezer);

    expect(playlist.tracks.map((t) => t.title)).toEqual(["Midnight City", "Nightcall"]);
    expect(playlist.tracks[0].fitScore).toBeGreaterThan(playlist.tracks[1].fitScore);
  });

  it("counts copies of the same playlist only once", async () => {
    const copied = [nightcall, midnightCity, oneOff];
    const deezer = fakeDeezer({ 10: copied, 11: [...copied], 12: [...copied] });

    const playlist = await buildVibePlaylist("drive", deezer);

    expect(playlist.sourcePlaylistCount).toBe(1);
    expect(playlist.tracks[0]).toMatchObject({ playlistHits: 1, fitLabel: "Exploratory pick" });
    expect(playlist.tracks[0].reason).toContain("so this is a guess");
  });

  it("returns an empty playlist when no listener playlists match", async () => {
    const playlist = await buildVibePlaylist("zzzz", fakeDeezer({}));
    expect(playlist.tracks).toEqual([]);
  });
});

describe("validateVibe", () => {
  it("rejects blank and overly long vibes", () => {
    expect(validateVibe("   ")).not.toBeNull();
    expect(validateVibe("x".repeat(201))).not.toBeNull();
    expect(validateVibe("rainy sunday")).toBeNull();
  });
});

describe("fit scores", () => {
  it("rate a song two vibe playlists share as a good fit (75%), not 25%", () => {
    expect(fitScoreFor(1)).toBeCloseTo(0.5, 2);
    expect(fitScoreFor(2)).toBeCloseTo(0.75, 2);
    expect(fitScoreFor(3)).toBeCloseTo(0.875, 3);
    expect(fitLabelFor(fitScoreFor(3))).toBe("Strong fit");
    expect(fitLabelFor(fitScoreFor(2))).toBe("Good fit");
    expect(fitLabelFor(fitScoreFor(1))).toBe("Exploratory pick");
  });

  it("weigh a playlist by how much of the vibe its name contains", () => {
    expect(playlistWeight("Late Night Drive!!", "late night drive")).toBe(1);
    expect(playlistWeight("night drive", "late night drive")).toBeCloseTo(0.83, 2);
    expect(playlistWeight("chill mix", "late night drive")).toBe(0.5);
  });
});

describe("leaveOutDisliked", () => {
  const song = (id: number): RecommendedTrack => ({
    id,
    title: `Song ${id}`,
    artist: "Artist",
    album: "Album",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: 3,
    fitScore: 0.9,
    fitLabel: "Strong fit",
    reason: "Because.",
  });
  const playlist: VibePlaylist = {
    vibe: "rainy day",
    sourcePlaylistCount: 15,
    basedOn: "15 listener playlists",
    tracks: [1, 2, 3, 4].map(song),
    reserve: [5, 6, 7].map(song),
    tuned: false,
  };
  const ids = (songs: RecommendedTrack[]) => songs.map((s) => s.id);

  it("swaps disliked songs for the next-best ones, keeping the length", () => {
    const result = leaveOutDisliked(playlist, new Set([2, 4]));
    expect(ids(result.tracks)).toEqual([1, 3, 5, 6]);
    expect(ids(result.reserve)).toEqual([7]);
    expect(result.leftOutDisliked).toBe(2);
  });

  it("skips disliked songs in the reserve too, so Trash never brings one back", () => {
    const result = leaveOutDisliked(playlist, new Set([1, 5]));
    expect(ids(result.tracks)).toEqual([2, 3, 4, 6]);
    expect(ids(result.reserve)).toEqual([7]);
  });

  it("gets shorter rather than reuse a disliked song when the reserve runs out", () => {
    const result = leaveOutDisliked(playlist, new Set([1, 2, 3, 5, 6, 7]));
    expect(ids(result.tracks)).toEqual([4]);
    expect(result.reserve).toEqual([]);
    expect(result.leftOutDisliked).toBe(3);
  });

  it("keeps the playlist as it was when every song in it was disliked", () => {
    expect(leaveOutDisliked(playlist, new Set([1, 2, 3, 4, 5, 6, 7]))).toBe(playlist);
  });

  it("leaves the playlist alone when nothing in it was disliked", () => {
    expect(leaveOutDisliked(playlist, new Set([99]))).toBe(playlist);
    expect(leaveOutDisliked(playlist, new Set())).toBe(playlist);
  });
});

describe("a vibe that matches nothing as typed", () => {
  // Only "late night drive" has listener playlists; anything longer finds none.
  function deezerKnowing(known: string, onSearch: (query: string) => void = () => {}): DeezerFetch {
    const base = fakeDeezer({ 10: [nightcall, midnightCity], 11: [nightcall], 12: [midnightCity, nightcall] });
    return async (path) => {
      if (path.startsWith("/search/playlist")) {
        const query = new URLSearchParams(path.split("?")[1]).get("q") ?? "";
        onSearch(query);
        return query === known ? base(path) : { data: [] };
      }
      return base(path);
    };
  }

  it("uses a shorter version of the words, and says which", async () => {
    const searched: string[] = [];
    const playlist = await buildVibePlaylist(
      "songs for a late night drive in the rain",
      deezerKnowing("late night drive", (query) => searched.push(query)),
    );
    expect(playlist.searchedInstead).toBe("late night drive");
    expect(playlist.vibe).toBe("songs for a late night drive in the rain");
    expect(playlist.tracks[0].title).toBe("Nightcall");
    expect(playlist.tracks[0].reason).toContain("late night drive");
    // The typed vibe, then shorter versions until one matches: never more than a few searches.
    expect(searched.slice(0, 3)).toEqual([
      "songs for a late night drive in the rain",
      "late night drive rain",
      "late night drive",
    ]);
  });

  it("doesn't change a vibe that matches as typed", async () => {
    const playlist = await buildVibePlaylist("late night drive", deezerKnowing("late night drive"));
    expect(playlist.searchedInstead).toBeUndefined();
    expect(playlist.tracks.length).toBeGreaterThan(0);
  });

  it("tries short phrases of a long vibe when its shorter versions all find nothing", async () => {
    // "road trip" is past the first round's six (all five or six words long).
    const searched: string[] = [];
    const playlist = await buildVibePlaylist(
      "late night drive with my friends across the desert in summer",
      deezerKnowing("late night drive", (query) => searched.push(query)),
    );
    expect(playlist.searchedInstead).toBe("late night drive");
    expect(playlist.tracks[0].title).toBe("Nightcall");
    expect(searched.length).toBeLessThanOrEqual(1 + 6 + 8 + 1);
  });

  it("comes back empty, as before, when no shorter version matches either", async () => {
    const playlist = await buildVibePlaylist("zzzz qqqq", deezerKnowing("late night drive"));
    expect(playlist.tracks).toEqual([]);
    expect(playlist.searchedInstead).toBeUndefined();
  });
});
