import { beforeEach, describe, expect, it } from "vitest";
import type { DeezerFetch } from "./deezer";
import { clearIsrcCache } from "./feelings";
import { buildArtistPlaylist, buildSeedPlaylist, parseIdList, PicksNotFoundError } from "./seeds";
import { NO_TUNING } from "./tune";

function track(id: number, title: string, artist: string, artistId = id * 100) {
  return {
    id,
    title,
    duration: 200,
    rank: 1000,
    link: `https://www.deezer.com/track/${id}`,
    artist: { id: artistId, name: artist },
    album: { title: `${title} album` },
  };
}

const nightcall = track(1, "Nightcall", "Kavinsky", 10);
const midnightCity = track(2, "Midnight City", "M83", 20);
const genesis = track(3, "Genesis", "Justice", 30);
const oddLook = track(4, "Odd Look", "Kavinsky", 10);
const randomSong = track(5, "Random Song", "Someone Else", 50);

/** A fake Deezer where Kavinsky's and M83's listeners overlap on Genesis by Justice. */
function fakeDeezer(): DeezerFetch {
  const responses: Record<string, unknown> = {
    "/track/1": nightcall,
    "/track/2": midnightCity,
    "/artist/10/radio": { data: [nightcall, oddLook, genesis, randomSong] },
    "/artist/10/related": { data: [{ name: "Justice" }] },
    "/artist/20/radio": { data: [genesis, midnightCity] },
    "/artist/20/related": { data: [] },
    "/artist/10": { id: 10, name: "Kavinsky" },
    "/artist/20": { id: 20, name: "M83" },
  };
  return async (path) => {
    const response = responses[path.split("?")[0]];
    // What Deezer answers for an id it doesn't have.
    if (!response) return { error: { type: "DataException", message: "no data", code: 800 } };
    return response;
  };
}

describe("parseIdList", () => {
  it("reads up to five song ids and rejects anything else", () => {
    expect(parseIdList("1, 2,2")).toEqual([1, 2]);
    expect(parseIdList("")).toBeNull();
    expect(parseIdList("1,abc")).toBeNull();
    expect(parseIdList("-4")).toBeNull();
    expect(parseIdList("1,2,3,4,5,6")).toBeNull();
  });
});

describe("buildSeedPlaylist", () => {
  it("puts songs that several picked songs point to first, and leaves out the picks", async () => {
    const playlist = await buildSeedPlaylist([1, 2], fakeDeezer());

    expect(playlist.vibe).toBe("Like “Nightcall” + “Midnight City”");
    expect(playlist.basedOn).toBe("2 songs you picked");
    const titles = playlist.tracks.map((t) => t.title);
    expect(titles[0]).toBe("Genesis");
    expect(titles).not.toContain("Nightcall");
    expect(titles).not.toContain("Midnight City");
    expect(playlist.tracks[0]).toMatchObject({ playlistHits: 2, fitLabel: "Strong fit" });
    expect(playlist.tracks[0].reason).toBe(
      "Kavinsky and M83 listeners also play this; Justice is a related artist to Kavinsky.",
    );
  });

  it("rates a related artist's song above a song only the radio suggests", async () => {
    const playlist = await buildSeedPlaylist([1], fakeDeezer());

    const byTitle = Object.fromEntries(playlist.tracks.map((t) => [t.title, t]));
    expect(byTitle["Odd Look"].fitScore).toBeGreaterThan(byTitle["Random Song"].fitScore);
    expect(byTitle["Odd Look"].reason).toBe("Kavinsky listeners also play this; more from Kavinsky.");
    expect(byTitle["Random Song"].fitLabel).toBe("Exploratory pick");
  });

  it("starts from artists too, keeping their own songs", async () => {
    const playlist = await buildArtistPlaylist([10, 20, 999], fakeDeezer());

    expect(playlist.vibe).toBe("Like Kavinsky + M83");
    expect(playlist.basedOn).toBe("2 artists you picked");
    const titles = playlist.tracks.map((t) => t.title);
    expect(titles[0]).toBe("Genesis");
    expect(titles).toContain("Nightcall");
  });

  it("says the picks are gone when Deezer has none of them (an old shared link)", async () => {
    await expect(buildSeedPlaylist([998, 999], fakeDeezer())).rejects.toThrow(
      new PicksNotFoundError("Those songs aren't on Deezer any more. Search for others."),
    );
    await expect(buildArtistPlaylist([999], fakeDeezer())).rejects.toThrow(
      new PicksNotFoundError("Those artists aren't on Deezer any more. Search for others."),
    );
  });

  it("fails like any Deezer outage when no pick could be looked up, instead of an empty playlist", async () => {
    const down: DeezerFetch = async () => {
      throw new Error("Deezer returned HTTP 503");
    };
    const busy: DeezerFetch = async () => ({ error: { type: "Exception", message: "Quota limit exceeded", code: 4 } });
    for (const deezer of [down, busy]) {
      const songs = buildSeedPlaylist([1], deezer);
      await expect(songs).rejects.toThrow();
      await expect(songs).rejects.not.toBeInstanceOf(PicksNotFoundError);
      await expect(buildArtistPlaylist([10], deezer)).rejects.not.toBeInstanceOf(PicksNotFoundError);
    }
  });

  it("leaves out a pick that's gone and keeps the rest", async () => {
    const playlist = await buildSeedPlaylist([1, 999], fakeDeezer());
    expect(playlist.vibe).toBe("Like “Nightcall”");
    expect(playlist.basedOn).toBe("1 song you picked");
    expect(playlist.tracks.length).toBeGreaterThan(0);
  });

  it("leaves a pick out of the title when its listeners' songs couldn't be loaded", async () => {
    const deezer = fakeDeezer();
    const m83RadioTimesOut: DeezerFetch = (path) =>
      path.startsWith("/artist/20/radio") ? Promise.reject(new Error("timeout")) : deezer(path);

    const songs = await buildSeedPlaylist([1, 2], m83RadioTimesOut);
    expect(songs.vibe).toBe("Like “Nightcall”");
    expect(songs.basedOn).toBe("1 song you picked");
    expect(songs.sourcePlaylistCount).toBe(1);

    const artists = await buildArtistPlaylist([10, 20], m83RadioTimesOut);
    expect(artists.vibe).toBe("Like Kavinsky");
    expect(artists.basedOn).toBe("1 artist you picked");
    expect(artists.tracks.length).toBeGreaterThan(0);
  });

  it("fails like a Deezer outage when no pick's listeners could be loaded, instead of blaming the picks", async () => {
    const deezer = fakeDeezer();
    const radiosDown: DeezerFetch = (path) =>
      path.includes("/radio") ? Promise.reject(new Error("timeout")) : deezer(path);
    for (const build of [buildSeedPlaylist([1, 2], radiosDown), buildArtistPlaylist([10, 20], radiosDown)]) {
      await expect(build).rejects.toThrow("Couldn't load the radio for any of the picks");
      await expect(build).rejects.not.toBeInstanceOf(PicksNotFoundError);
    }
  });
});

describe("buildSeedPlaylist with picks that share nothing", () => {
  it("alternates between the picks even when one pick's suggestions score higher", async () => {
    const aSongs = [11, 12, 13].map((id) => track(id, `A${id}`, `A artist ${id}`));
    const bSongs = [21, 22, 23].map((id) => track(id, `B${id}`, `B artist ${id}`));
    const responses: Record<string, unknown> = {
      "/track/1": track(1, "Seed A", "Artist A", 10),
      "/track/2": track(2, "Seed B", "Artist B", 20),
      "/artist/10/radio": { data: aSongs },
      "/artist/20/radio": { data: bSongs },
      // A's suggestions are all related artists, so they score higher than B's.
      "/artist/10/related": { data: aSongs.map((song) => ({ name: song.artist.name })) },
    };
    const deezer: DeezerFetch = async (path) => responses[path.split("?")[0]] ?? { data: [] };

    const playlist = await buildSeedPlaylist([1, 2], deezer);

    const sides = playlist.tracks.map((t) => t.title[0]);
    expect(sides.slice(0, 4).sort()).toEqual(["A", "A", "B", "B"]);
  });
});

describe("buildSeedPlaylist with a vibe added", () => {
  const summerHit = track(6, "Summer Song", "Justice", 30);
  const strangerSummer = track(7, "Stranger's Summer", "Unrelated Band", 70);

  /** Kavinsky's fake Deezer, plus two listener playlists named "summer". */
  function deezerWithSummer(): DeezerFetch {
    const base = fakeDeezer();
    return async (path) => {
      if (path.startsWith("/search/playlist")) {
        return { data: [10, 11].map((id) => ({ id, title: "summer", nb_tracks: 20 })) };
      }
      if (path.startsWith("/playlist/10/")) return { data: [genesis, summerHit, strangerSummer] };
      if (path.startsWith("/playlist/11/")) return { data: [summerHit, track(8, "Filler", "Filler Band", 80)] };
      return base(path);
    };
  }

  it("puts songs that fit both the picks and the vibe first, and says so", async () => {
    const playlist = await buildSeedPlaylist([1], deezerWithSummer(), { vibe: " summer " });

    expect(playlist.vibe).toBe("Like “Nightcall”, but summer");
    expect(playlist.basedOn).toBe("1 song you picked · 2 songs fit “summer”");
    const titles = playlist.tracks.map((t) => t.title);
    // Summer Song isn't on Kavinsky's radio, but it's by a related artist and two listeners filed it under summer.
    expect(titles.slice(0, 2)).toEqual(["Summer Song", "Genesis"]);
    expect(playlist.tracks[0].reason).toContain("2 listeners filed it under “summer”");
  });

  it("keeps a song only one listener filed under the vibe behind the picks' own best songs", async () => {
    const onRadioArtist = track(9, "Barely Summer", "Someone Else", 50);
    const deezer: DeezerFetch = async (path) => {
      if (path.startsWith("/search/playlist")) return { data: [{ id: 10, title: "summer", nb_tracks: 20 }] };
      if (path.startsWith("/playlist/10/")) return { data: [onRadioArtist, track(8, "Filler", "Filler Band", 80)] };
      return fakeDeezer()(path);
    };

    const playlist = await buildSeedPlaylist([1], deezer, { vibe: "summer" });

    const titles = playlist.tracks.map((t) => t.title);
    expect(titles).toContain("Barely Summer");
    expect(titles.indexOf("Barely Summer")).toBeGreaterThan(titles.indexOf("Odd Look"));
  });

  it("leaves out vibe songs by artists the picks' listeners don't play", async () => {
    const playlist = await buildSeedPlaylist([1], deezerWithSummer(), { vibe: "summer" });
    expect(playlist.tracks.map((t) => t.title)).not.toContain("Stranger's Summer");
  });

  it("owns up when no song fits the vibe, instead of claiming it", async () => {
    const playlist = await buildSeedPlaylist([1], fakeDeezer(), { vibe: "polka" });
    expect(playlist.vibe).toBe("Like “Nightcall”");
    expect(playlist.basedOn).toBe("1 song you picked · no songs matched “polka”, so it's left out");
  });

  it("works the same without a vibe", async () => {
    const playlist = await buildSeedPlaylist([1], deezerWithSummer());
    expect(playlist.vibe).toBe("Like “Nightcall”");
    expect(playlist.tracks.map((t) => t.title)).not.toContain("Summer Song");
  });
});

describe("a feeling on a playlist made from songs", () => {
  beforeEach(() => clearIsrcCache());

  // Artist radio leaves ISRCs out, so each song is looked up on its own.
  const songs = [nightcall, oddLook, genesis, randomSong];
  const energy: Record<string, number> = { ISRC1: 0.8, ISRC4: 0.9, ISRC3: 0.2, ISRC5: 0.1 };
  const feelLookup = async (isrcs: string[]) =>
    new Map(isrcs.map((isrc) => [isrc, { energy: energy[isrc], valence: 0.5, danceability: 0.5 }]));

  function deezerWithCodes(): DeezerFetch {
    const base = fakeDeezer();
    return async (path) => {
      const song = songs.find(({ id }) => path === `/track/${id}`);
      return song ? { ...song, isrc: `ISRC${song.id}` } : base(path);
    };
  }

  it("looks up the songs' codes and keeps the ones that sound calm", async () => {
    const playlist = await buildSeedPlaylist([1], deezerWithCodes(), {
      tuning: { ...NO_TUNING, feeling: "calm" },
      feelLookup,
    });
    const titles = playlist.tracks.map((song) => song.title);
    expect(titles).toContain("Random Song");
    expect(titles).not.toContain("Odd Look");
    expect(playlist.feeling).toBe("calm");
    expect(playlist.feelingUnchecked).toBeUndefined();
  });

  it("says so when the feelings couldn't be looked up", async () => {
    const original = console.error;
    console.error = () => {};
    const playlist = await buildSeedPlaylist([1], deezerWithCodes(), {
      tuning: { ...NO_TUNING, feeling: "calm" },
      feelLookup: async () => {
        throw new Error("down");
      },
    });
    console.error = original;
    expect(playlist.feelingUnchecked).toBe(true);
    expect(playlist.feeling).toBeUndefined();
  });
});
