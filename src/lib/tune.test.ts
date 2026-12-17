import { beforeEach, describe, expect, it } from "vitest";
import type { DeezerFetch } from "./deezer";
import { buildVibePlaylist } from "./recommend";
import {
  applyMix,
  applyTuning,
  clearAlbumCache,
  decadeLabel,
  isAlternateVersion,
  isBlockedArtist,
  knownAlbumYear,
  NO_TUNING,
  parseTuning,
  TUNING_KEYS,
  tuningFromLink,
  linkWithTuning,
  tuningParams,
  withTuning,
  type Tuning,
} from "./tune";

function track(id: number, artist: string, albumId: number, explicit = false) {
  return {
    track: {
      id,
      title: `Song ${id}`,
      duration: 200,
      rank: 1000,
      link: "",
      explicit_lyrics: explicit,
      artist: { name: artist },
      album: { id: albumId, title: "" },
    },
  };
}

/** Albums 1 and 2 are from the 80s (album 2 is Country, genre 84); album 3 is from 2015. */
function albumDeezer(calls: string[] = []): DeezerFetch {
  const albums: Record<string, unknown> = {
    "/album/1": { release_date: "1984-05-01", genre_id: 152, genres: { data: [{ id: 152 }] } },
    "/album/2": { release_date: "1988-01-01", genre_id: 84, genres: { data: [{ id: 84 }] } },
    "/album/3": { release_date: "2015-09-09", genre_id: 132 },
  };
  return async (path) => {
    calls.push(path);
    return albums[path] ?? { error: { code: 800, message: "no data" } };
  };
}

const tune = (changes: Partial<Tuning>): Tuning => ({ ...NO_TUNING, ...changes });

beforeEach(() => clearAlbumCache());

describe("parseTuning", () => {
  it("reads every setting and round-trips through tuningParams", () => {
    const tuning = tune({
      decade: 1990,
      skipGenreIds: [84, 2],
      blockedArtists: ["Drake", "Nickelback"],
      cleanOnly: true,
      mix: "deep",
      feeling: "calm",
    });
    expect(parseTuning(tuningParams(tuning))).toEqual(tuning);
    expect(parseTuning(new URLSearchParams())).toEqual(NO_TUNING);
  });

  it("rejects settings that aren't on offer", () => {
    expect(parseTuning(new URLSearchParams("decade=1985"))).toBe("Pick a decade from the list.");
    expect(parseTuning(new URLSearchParams("skipGenres=abc"))).toBe("Pick genres to skip from the list.");
    expect(parseTuning(new URLSearchParams("mix=famous"))).toBe("Pick hits, balanced or deep cuts.");
    expect(parseTuning(new URLSearchParams("feel=angry"))).toBe("Pick a feeling from the list.");
    const tooMany = new URLSearchParams(Array.from({ length: 11 }, (_, i) => ["block", `Artist ${i}`]));
    expect(parseTuning(tooMany)).toContain("up to 10");
  });
});

describe("tuning in a shared page link", () => {
  const tuned: Tuning = {
    decade: 1990,
    skipGenreIds: [116],
    onlyGenreId: 152,
    blockedArtists: ["Drake", "Tame Impala"],
    cleanOnly: true,
    originalsOnly: true,
    mix: "deep",
    feeling: "calm",
  };

  it("comes back the same after going into a link", () => {
    const link = new URLSearchParams("v=late night drive&" + tuningParams(tuned).toString());
    expect(tuningFromLink(link)).toEqual(tuned);
  });

  it("starts untuned from a broken or hand-edited link instead of failing", () => {
    expect(tuningFromLink(new URLSearchParams("v=road trip&feel=angry"))).toEqual(NO_TUNING);
    expect(tuningFromLink(new URLSearchParams("v=road trip&decade=1985"))).toEqual(NO_TUNING);
    expect(tuningFromLink(new URLSearchParams("v=road trip"))).toEqual(NO_TUNING);
  });

  it("ignores only the broken setting and keeps the rest (a link cut off mid-way)", () => {
    // Before, "feel=cal" dropped Clean lyrics too, and the page rewrote the address without it.
    expect(tuningFromLink(new URLSearchParams("v=road trip&clean=1&mix=deep&feel=cal"))).toEqual({
      ...NO_TUNING,
      cleanOnly: true,
      mix: "deep",
    });
    expect(
      tuningFromLink(new URLSearchParams("seeds=1&decade=19&skipGenres=116&block=Drake&block=Toto&originals=1")),
    ).toEqual({ ...NO_TUNING, skipGenreIds: [116], blockedArtists: ["Drake", "Toto"], originalsOnly: true });
  });

  it("swaps the tuning in a page address and leaves the rest as written", () => {
    const calm = { ...NO_TUNING, feeling: "calm" as const };
    expect(withTuning("?v=late%20night%20drive", calm)).toBe("?v=late%20night%20drive&feel=calm");
    expect(withTuning("?v=late%20night%20drive&feel=calm&decade=1990", NO_TUNING)).toBe("?v=late%20night%20drive");
    expect(withTuning("?seeds=1,2&vibe=sad&block=Drake&block=Toto", { ...NO_TUNING, blockedArtists: ["SZA"] })).toBe(
      "?seeds=1,2&vibe=sad&block=SZA",
    );
    expect(withTuning("", NO_TUNING)).toBe("");
  });

  it("puts tuning into a page address, with or without its own parameters", () => {
    const calm = { ...NO_TUNING, feeling: "calm" as const };
    expect(linkWithTuning("/vibe?v=gym%20hype&feel=sad", calm)).toBe("/vibe?v=gym%20hype&feel=calm");
    expect(linkWithTuning("/vibe", calm)).toBe("/vibe?feel=calm");
    expect(linkWithTuning("/songs?seeds=1,2", NO_TUNING)).toBe("/songs?seeds=1,2");
  });

  it("keeps a parameter with a stray % in its name instead of throwing", () => {
    // A hand-typed "&50%off" used to throw "URI malformed", and the playlist never loaded.
    const calm = { ...NO_TUNING, feeling: "calm" as const };
    expect(linkWithTuning("/vibe?v=rainy%20day&50%off", calm)).toBe("/vibe?v=rainy%20day&50%off&feel=calm");
    expect(withTuning("?v=rainy&feel=sad&x%=1&%E0%A4%A=2", calm)).toBe("?v=rainy&x%=1&%E0%A4%A=2&feel=calm");
    expect(withTuning("?v=rainy&f%65el=sad", NO_TUNING)).toBe("?v=rainy");
  });

  it("names every parameter tuning writes, so a page link can swap them all out", () => {
    const written = new Set(tuningParams(tuned).keys());
    expect([...written].sort()).toEqual([...TUNING_KEYS].sort());
  });
});

describe("applyMix", () => {
  // Already in fit order; rank is Deezer's popularity (higher is more played).
  const songs = [
    { title: "Best fit, obscure", track: { rank: 1000 } },
    { title: "Hit", track: { rank: 900000 } },
    { title: "Deep cut", track: { rank: 5000 } },
    { title: "Big hit", track: { rank: 950000 } },
  ];
  const titles = (list: { title: string }[]) => list.map((song) => song.title);

  it("keeps the better-known half for hits, in fit order", () => {
    expect(titles(applyMix(songs, "hits"))).toEqual(["Hit", "Big hit"]);
  });

  it("keeps the lesser-known half for deep cuts, in fit order", () => {
    expect(titles(applyMix(songs, "deep"))).toEqual(["Best fit, obscure", "Deep cut"]);
  });

  it("keeps everything when balanced", () => {
    expect(applyMix(songs, null)).toBe(songs);
  });
});

describe("decadeLabel", () => {
  it("writes decades the way playlist names do", () => {
    expect(decadeLabel(1980)).toBe("80s");
    expect(decadeLabel(2000)).toBe("2000s");
    expect(decadeLabel(2020)).toBe("2020s");
  });
});

describe("applyTuning", () => {
  const songs = [track(1, "Toto", 1), track(2, "Dolly Parton", 2), track(3, "Drake", 3, true), track(4, "Mystery", 99)];

  it("blocks artists (any case) and explicit songs without looking anything up", async () => {
    const calls: string[] = [];
    const kept = await applyTuning(songs, tune({ blockedArtists: ["toto"], cleanOnly: true }), albumDeezer(calls), 10);
    expect(kept.map((s) => s.track.artist.name)).toEqual(["Dolly Parton", "Mystery"]);
    expect(calls).toEqual([]);
  });

  it("keeps only songs from the chosen decade, minus skipped genres", async () => {
    const kept = await applyTuning(songs, tune({ decade: 1980, skipGenreIds: [84] }), albumDeezer(), 10);
    // Dolly is Country, Drake is 2015, and Mystery's album can't be found, so only Toto fits.
    expect(kept.map((s) => s.track.artist.name)).toEqual(["Toto"]);
  });

  it("stops looking up albums once it has enough songs, and remembers albums it saw", async () => {
    const many = Array.from({ length: 30 }, (_, i) => track(100 + i, `Artist ${i}`, 1));
    const calls: string[] = [];
    const kept = await applyTuning(many, tune({ decade: 1980 }), albumDeezer(calls), 5);
    expect(kept.length).toBeGreaterThanOrEqual(5);
    expect(calls).toEqual(["/album/1"]);
  });

  it("tries an album again on the next request if its lookup failed", async () => {
    let attempts = 0;
    const flaky: DeezerFetch = async () => {
      attempts += 1;
      return attempts === 1 ? { error: { message: "down" } } : { release_date: "1985-01-01" };
    };
    expect(await applyTuning([track(1, "Toto", 7)], tune({ decade: 1980 }), flaky, 1)).toHaveLength(0);
    expect(await applyTuning([track(1, "Toto", 7)], tune({ decade: 1980 }), flaky, 1)).toHaveLength(1);
  });

  it("remembers the release years it found, for telling songs apart (see diversify.ts)", async () => {
    expect(knownAlbumYear(1)).toBeNull();
    await applyTuning(songs, tune({ decade: 1980 }), albumDeezer(), 10);
    expect([1, 2, 3, 99].map(knownAlbumYear)).toEqual([1984, 1988, 2015, null]);
    expect(knownAlbumYear(undefined)).toBeNull();
    clearAlbumCache();
    expect(knownAlbumYear(1)).toBeNull();
  });
});

describe("tuned playlists", () => {
  it("search listener playlists named for the decade, falling back when there are too few", async () => {
    const searches: string[] = [];
    const deezer = (playlistsFor: (query: string) => number): DeezerFetch => async (path) => {
      if (path.startsWith("/search/playlist")) {
        const query = decodeURIComponent(path.match(/q=([^&]*)/)![1]);
        searches.push(query);
        return { data: Array.from({ length: playlistsFor(query) }, (_, i) => ({ id: 10 + i, title: query, nb_tracks: 10 })) };
      }
      const id = Number(path.match(/\/playlist\/(\d+)\//)?.[1]);
      if (id) return { data: [{ ...track(id, `Artist ${id}`, 1).track }] };
      return { release_date: "1985-01-01" };
    };

    const eighties = await buildVibePlaylist("drive", deezer(() => 4), { tuning: tune({ decade: 1980 }) });
    expect(searches).toEqual(["drive 80s"]);
    expect(eighties.tracks[0].reason).toContain("“drive 80s”");

    searches.length = 0;
    await buildVibePlaylist("gym", deezer((query) => (query.includes("80s") ? 1 : 4)), { tuning: tune({ decade: 1980 }) });
    expect(searches).toEqual(["gym 80s", "gym"]);

    // With a genre, shorter versions of the vibe get the genre too: "rainy jazz" when "rainy
    // sunday morning jazz" has too few playlists.
    searches.length = 0;
    clearAlbumCache(); // Album 1 was remembered above without a genre.
    const genreDeezer: DeezerFetch = async (path) => {
      if (path === "/genre") return { data: [{ id: 129, name: "Jazz" }] };
      if (path.startsWith("/album/")) return { release_date: "1985-01-01", genre_id: 129 };
      return deezer((query) => (query === "rainy sunday jazz" ? 4 : query.endsWith("jazz") ? 1 : 4))(path);
    };
    const jazz = await buildVibePlaylist("rainy sunday morning", genreDeezer, { tuning: tune({ onlyGenreId: 129 }) });
    // Tried all at once; the first in order with enough playlists wins.
    expect(searches).toEqual(["rainy sunday morning jazz", "rainy sunday jazz", "sunday morning jazz", "rainy jazz"]);
    expect(jazz.tracks[0]?.reason).toContain("“rainy sunday jazz”");
  });

  it("say they were tuned, so an empty result can explain why", async () => {
    const deezer: DeezerFetch = async (path) => {
      if (path.startsWith("/search/playlist")) return { data: [{ id: 10, title: "drive", nb_tracks: 10 }] };
      if (path.startsWith("/playlist/10/")) return { data: [{ ...track(1, "Toto", 1).track }] };
      return { error: { message: "unknown" } };
    };
    const blocked = await buildVibePlaylist("drive", deezer, { tuning: tune({ blockedArtists: ["Toto"] }) });
    expect(blocked).toMatchObject({ tracks: [], tuned: true });
    const plain = await buildVibePlaylist("drive", deezer);
    expect(plain.tuned).toBe(false);
    expect(plain.tracks).toHaveLength(1);
  });
});

describe("a feeling on a whole playlist", () => {
  // Songs 1–4 by different artists; 1 and 3 are energetic, 2 and 4 quiet.
  const deezer: DeezerFetch = async (path) => {
    if (path.startsWith("/search/playlist")) return { data: [{ id: 10, title: "drive", nb_tracks: 10 }] };
    if (path.startsWith("/playlist/10/")) {
      return { data: [1, 2, 3, 4].map((id) => ({ ...track(id, `Artist ${id}`, id).track, isrc: `USABC000000${id}` })) };
    }
    return { error: { message: "unknown" } };
  };
  const energy: Record<string, number> = { USABC0000001: 0.9, USABC0000002: 0.2, USABC0000003: 0.8, USABC0000004: 0.1 };
  const feelLookup = async (isrcs: string[]) =>
    new Map(isrcs.map((isrc) => [isrc, { energy: energy[isrc], valence: 0.5, danceability: 0.5 }]));

  it("keeps the songs that lean toward it", async () => {
    const upbeat = await buildVibePlaylist("drive", deezer, { tuning: tune({ feeling: "upbeat" }), feelLookup });
    expect(upbeat.tracks.map((song) => song.id)).toEqual([1, 3]);
    expect(upbeat.tuned).toBe(true);
    expect(upbeat.feelingUnchecked).toBeUndefined();
    const calm = await buildVibePlaylist("drive", deezer, { tuning: tune({ feeling: "calm" }), feelLookup });
    expect(calm.tracks.map((song) => song.id)).toEqual([2, 4]);
  });

  it("names the feeling it applied, so the playlist can show it", async () => {
    const calm = await buildVibePlaylist("drive", deezer, { tuning: tune({ feeling: "calm" }), feelLookup });
    expect(calm.feeling).toBe("calm");
    const plain = await buildVibePlaylist("drive", deezer, { feelLookup });
    expect(plain.feeling).toBeUndefined();
  });

  it("keeps every song, and says it couldn't check, when the feelings can't be looked up", async () => {
    const down = async (): Promise<never> => {
      throw new Error("down");
    };
    const original = console.error;
    console.error = () => {};
    const playlist = await buildVibePlaylist("drive", deezer, { tuning: tune({ feeling: "happy" }), feelLookup: down });
    console.error = original;
    expect(playlist.tracks).toHaveLength(4);
    expect(playlist.feelingUnchecked).toBe(true);
    expect(playlist.feeling).toBeUndefined();
  });
});


describe("isAlternateVersion", () => {
  it("spots remixes, live, sped-up, slowed and other versions in brackets or after a dash", () => {
    for (const title of [
      "Crazy (Nôze Remix)",
      "Yellow - Live in Paris",
      "Snowfall (sped up)",
      "Heather (Slowed + Reverb)",
      "Blinding Lights [Instrumental]",
      "Someone Like You (Acoustic)",
      "Levels - Skrillex Remix",
      // From real "sped up" and "tiktok remix" playlists on 2026-12-04, missed before:
      "dark red sped up",
      "505 sped up",
      "heather slowed + reverb",
      "go (Lower & Slower)",
      "Snowman (Lofi Version)",
    ]) {
      expect(isAlternateVersion(title), title).toBe(true);
    }
  });

  it("spots songs by Nightcore channels, whose titles name no version", () => {
    expect(isAlternateVersion("Die Young", "Nightcore Reality")).toBe(true);
    expect(isAlternateVersion("Savage", "Nightcore")).toBe(true);
    expect(isAlternateVersion("Push the Feeling On", "Nightcrawlers")).toBe(false);
  });

  it("keeps originals, even ones whose names contain those words", () => {
    for (const title of [
      "Live Forever",
      "Remix",
      "Bohemian Rhapsody (Remastered 2011)",
      "Strobe (Radio Edit)",
      "No Guidance (feat. Drake)",
      "Sunflower (with Swae Lee)",
      "Midnight City",
      "Sped Up",
      "Slowed (feat. Someone)",
    ]) {
      expect(isAlternateVersion(title), title).toBe(false);
    }
  });

  it("leaves alternate versions out of a playlist when asked", async () => {
    const songs = [track(1, "A", 1), track(2, "B", 2)];
    songs[1].track.title = "Song 2 (Sped Up)";
    const kept = await applyTuning(songs, { ...NO_TUNING, originalsOnly: true }, albumDeezer(), 10);
    expect(kept.map(({ track }) => track.id)).toEqual([1]);
    expect(await applyTuning(songs, NO_TUNING, albumDeezer(), 10)).toHaveLength(2);
  });
});

describe("isBlockedArtist", () => {
  it("blocks the artist by its full name or by whole words in it", () => {
    expect(isBlockedArtist("Kanye West", "Kanye")).toBe(true);
    expect(isBlockedArtist("Tyler, The Creator", "tyler")).toBe(true);
    expect(isBlockedArtist("Beyoncé", "beyonce")).toBe(true);
    expect(isBlockedArtist("Daft Punk", "daft punk")).toBe(true);
  });

  it("doesn't block artists that only share letters", () => {
    expect(isBlockedArtist("Yeat", "Ye")).toBe(false);
    expect(isBlockedArtist("Drake Bell", "Drakeo")).toBe(false);
    expect(isBlockedArtist("Drake", "")).toBe(false);
  });
});

describe("keeping one genre", () => {
  beforeEach(() => clearAlbumCache());

  it("keeps only songs whose album is in that genre", async () => {
    // Album 2 is Country (84); albums 1 and 3 aren't.
    const songs = [track(1, "A", 1), track(2, "B", 2), track(3, "C", 3)];
    const kept = await applyTuning(songs, { ...NO_TUNING, onlyGenreId: 84 }, albumDeezer(), 10);
    expect(kept.map(({ track }) => track.id)).toEqual([2]);
  });

  it("goes in and out of a link, and turns away a bad one", () => {
    expect(parseTuning(new URLSearchParams("onlyGenre=152"))).toMatchObject({ onlyGenreId: 152 });
    expect(parseTuning(new URLSearchParams("onlyGenre=rock"))).toBe("Pick a genre from the list.");
  });
});
