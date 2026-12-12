import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeezerFetch } from "./deezer";
import {
  applyFeeling,
  clearFeelCache,
  clearIsrcCache,
  soundsFor,
  FEELING_LOOKUP_LIMIT,
  feelingScore,
  fillMissingIsrcs,
  reccoBeatsLookup,
  titleWithFeeling,
  type FeelLookup,
  type SongFeel,
} from "./feelings";

/** A ranked song with an ISRC made from its number, like "USABC0000003". */
function song(n: number, isrc: string | undefined = `USABC${String(n).padStart(7, "0")}`) {
  return { name: `song ${n}`, track: { isrc } };
}

const feel = (energy: number, valence = 0.5, danceability = 0.5): SongFeel => ({ energy, valence, danceability });

/** A lookup that knows the songs given, by ISRC. */
function lookupOf(known: Record<string, SongFeel>): FeelLookup {
  return async (isrcs) => new Map(isrcs.filter((isrc) => known[isrc]).map((isrc) => [isrc, known[isrc]]));
}

describe("feeling scores", () => {
  it("scores upbeat by energy and calm by its opposite", () => {
    expect(feelingScore(feel(0.9), "upbeat")!).toBeGreaterThan(feelingScore(feel(0.2), "upbeat")!);
    expect(feelingScore(feel(0.2), "calm")!).toBeGreaterThan(feelingScore(feel(0.9), "calm")!);
  });

  it("scores happy and sad by valence, and danceable by danceability", () => {
    expect(feelingScore(feel(0.5, 0.9), "happy")!).toBeGreaterThan(feelingScore(feel(0.5, 0.1), "happy")!);
    expect(feelingScore(feel(0.5, 0.1), "sad")!).toBeGreaterThan(feelingScore(feel(0.5, 0.9), "sad")!);
    expect(feelingScore(feel(0.5, 0.5, 0.9), "danceable")!).toBeGreaterThan(feelingScore(feel(0.5, 0.5, 0.1), "danceable")!);
  });
});

describe("leaning a playlist toward a feeling", () => {
  const ranked = [1, 2, 3, 4, 5, 6].map((n) => song(n));
  // Songs 2, 4 and 6 are energetic; 1, 3 and 5 are quiet.
  const known = Object.fromEntries(ranked.map((s, i) => [s.track.isrc!, feel(i % 2 === 1 ? 0.9 : 0.2, 0.1 * i)]));

  it("keeps the more upbeat half, still in ranked order", async () => {
    const result = await applyFeeling(ranked, "upbeat", lookupOf(known));
    expect(result.songs.map((s) => s.name)).toEqual(["song 2", "song 4", "song 6"]);
    expect(result.checked).toBe(true);
  });

  it("keeps the more acoustic half for acoustic, keeping songs whose acousticness is unknown", async () => {
    const withAcoustic = {
      ...known,
      [ranked[0].track.isrc!]: { ...feel(0.2), acousticness: 0.9 },
      [ranked[1].track.isrc!]: { ...feel(0.9), acousticness: 0.1 },
      [ranked[2].track.isrc!]: { ...feel(0.2), acousticness: 0.7 },
      [ranked[3].track.isrc!]: { ...feel(0.9), acousticness: 0.2 },
    };
    const result = await applyFeeling(ranked, "acoustic", lookupOf(withAcoustic));
    // Songs 5 and 6 have no acousticness, so they stay rather than being guessed about.
    expect(result.songs.map((s) => s.name)).toEqual(["song 1", "song 3", "song 5", "song 6"]);
    expect(result.checked).toBe(true);
  });

  it("keeps the calmer half for calm", async () => {
    const result = await applyFeeling(ranked, "calm", lookupOf(known));
    expect(result.songs.map((s) => s.name)).toEqual(["song 1", "song 3", "song 5"]);
  });

  it("changes nothing, and looks nothing up, with no feeling chosen", async () => {
    const lookup = vi.fn(lookupOf(known));
    const result = await applyFeeling(ranked, null, lookup);
    expect(result.songs).toBe(ranked);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("keeps songs the service doesn't know, or that have no ISRC, in their place", async () => {
    const withUnknown = [song(1), song(7, "GBXYZ9999999"), song(2), song(8, undefined), song(3), song(4)];
    const result = await applyFeeling(withUnknown, "upbeat", lookupOf(known));
    expect(result.songs.map((s) => s.name)).toEqual(["song 7", "song 2", "song 8", "song 4"]);
  });

  it("leaves the playlist as it is, and says so, when the service can't be reached", async () => {
    const failing: FeelLookup = async () => {
      throw new Error("ReccoBeats answered 503");
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await applyFeeling(ranked, "happy", failing);
    expect(result).toEqual({ songs: ranked, checked: false });
  });

  it("says it couldn't check when the service knows none of the songs", async () => {
    const result = await applyFeeling(ranked, "happy", lookupOf({}));
    expect(result).toEqual({ songs: ranked, checked: false });
  });

  it("says it couldn't check, rather than claim the feeling, when it knows only one song", async () => {
    const first = ranked[0].track.isrc!;
    const result = await applyFeeling(ranked, "happy", lookupOf({ [first]: known[first] }));
    expect(result).toEqual({ songs: ranked, checked: false });
  });

  it("only looks up the best songs", async () => {
    const many = Array.from({ length: FEELING_LOOKUP_LIMIT + 30 }, (_, i) => song(i + 1));
    const lookup = vi.fn(lookupOf({}));
    await applyFeeling(many, "sad", lookup);
    expect(lookup.mock.calls[0][0]).toHaveLength(FEELING_LOOKUP_LIMIT);
  });
});

describe("looking songs up on ReccoBeats", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearFeelCache();
  });

  /** Answers like ReccoBeats: every copy of each known ISRC. */
  function stubReccoBeats(rows: (SongFeel & { isrc: string })[], status = 200) {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ content: rows }), { status }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("asks for at most 40 songs per request and uses the first copy of each", async () => {
    const isrcs = Array.from({ length: 45 }, (_, i) => `USABC${String(i).padStart(7, "0")}`);
    const fetchMock = stubReccoBeats([
      { isrc: isrcs[0], ...feel(0.7) },
      { isrc: isrcs[0], ...feel(0.1) },
    ]);
    const found = await reccoBeatsLookup(isrcs);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const asked = fetchMock.mock.calls.map((call) => new URL(String((call as unknown[])[0])).searchParams.get("ids")!.split(","));
    expect(asked.map((ids) => ids.length)).toEqual([40, 5]);
    expect(found.get(isrcs[0])?.energy).toBe(0.7);
    expect(found.size).toBe(1);
  });

  it("keeps acousticness when it's a 0–1 measure and leaves it out when it isn't", async () => {
    stubReccoBeats([
      { isrc: "USABC0000001", ...feel(0.5), acousticness: 0.8 },
      { isrc: "USABC0000002", ...feel(0.5), acousticness: 7 },
    ]);
    const found = await reccoBeatsLookup(["USABC0000001", "USABC0000002"]);
    expect(found.get("USABC0000001")?.acousticness).toBe(0.8);
    expect(found.get("USABC0000002")).toEqual(feel(0.5));
  });

  it("keeps a believable tempo and leaves out 0 or nonsense", async () => {
    stubReccoBeats([
      { isrc: "USABC0000001", ...feel(0.5), tempo: 165.99 },
      { isrc: "USABC0000002", ...feel(0.5), tempo: 0 },
    ]);
    const found = await reccoBeatsLookup(["USABC0000001", "USABC0000002"]);
    expect(found.get("USABC0000001")?.tempo).toBe(165.99);
    expect(found.get("USABC0000002")?.tempo).toBeUndefined();
  });

  it("remembers answers, including songs it doesn't know", async () => {
    const fetchMock = stubReccoBeats([{ isrc: "USABC0000001", ...feel(0.5) }]);
    await reccoBeatsLookup(["USABC0000001", "USABC0000002"]);
    await reccoBeatsLookup(["USABC0000001", "USABC0000002"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("skips codes that aren't ISRCs instead of sending them", async () => {
    const fetchMock = stubReccoBeats([]);
    await reccoBeatsLookup(["not an isrc", "../../etc"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws when ReccoBeats answers with an error", async () => {
    stubReccoBeats([], 429);
    await expect(reccoBeatsLookup(["USABC0000001"])).rejects.toThrow("429");
  });
});

describe("filling in missing song codes", () => {
  afterEach(() => clearIsrcCache());

  const song = (id: number, isrc?: string) => ({
    track: { id, title: `Song ${id}`, duration: 200, rank: 1, link: "", isrc, artist: { name: "A" }, album: { title: "" } },
  });

  it("looks up only the best songs that lack one, and remembers each", async () => {
    const asked: string[] = [];
    const deezer: DeezerFetch = async (path) => {
      asked.push(path);
      return { isrc: `CODE${path.split("/")[2]}` };
    };
    const songs = [song(1), song(2, "HAS2"), song(3), song(4)];
    const filled = await fillMissingIsrcs(songs, deezer, 3);
    expect(filled.map(({ track }) => track.isrc)).toEqual(["CODE1", "HAS2", "CODE3", undefined]);
    expect(asked.sort()).toEqual(["/track/1", "/track/3"]);
    await fillMissingIsrcs(songs, deezer, 3);
    expect(asked).toHaveLength(2);
  });

  it("leaves a song without a code when Deezer has none or can't be reached", async () => {
    const none: DeezerFetch = async () => ({ error: { message: "no data", code: 800 } });
    expect((await fillMissingIsrcs([song(1)], none))[0].track.isrc).toBeUndefined();
    const down: DeezerFetch = async () => {
      throw new Error("down");
    };
    expect((await fillMissingIsrcs([song(2)], down))[0].track.isrc).toBeUndefined();
  });

  it("asks again next time after Deezer was too busy to answer, but not after 'no data'", async () => {
    let busy = true;
    const asked: string[] = [];
    const deezer: DeezerFetch = async (path) => {
      asked.push(path);
      if (path === "/track/9") return { error: { message: "no data", code: 800 } };
      return busy ? { error: { message: "Quota limit exceeded", code: 4 } } : { isrc: "CODE5" };
    };
    expect((await fillMissingIsrcs([song(5), song(9)], deezer))[0].track.isrc).toBeUndefined();
    busy = false;
    const again = await fillMissingIsrcs([song(5), song(9)], deezer);
    expect(again[0].track.isrc).toBe("CODE5");
    expect(asked.filter((path) => path === "/track/9")).toHaveLength(1);
  });

  it("gives up on codes Deezer is too slow to send, so Feel can't hang on a struggling Deezer", async () => {
    const hung: DeezerFetch = () => new Promise(() => {});
    const started = Date.now();
    const filled = await fillMissingIsrcs([song(11), song(12, "HAS12")], hung, 30, 50);
    expect(Date.now() - started).toBeLessThan(1000);
    expect(filled.map(({ track }) => track.isrc)).toEqual([undefined, "HAS12"]);
  });
});

describe("titleWithFeeling", () => {
  it("swaps, adds or removes the feeling note in a playlist page's title", () => {
    expect(titleWithFeeling("“late night drive” playlist (Calm) · Viber", "upbeat")).toBe(
      "“late night drive” playlist (Upbeat) · Viber",
    );
    expect(titleWithFeeling("Songs like Nightcall · Viber", "sad")).toBe("Songs like Nightcall (Sad) · Viber");
    expect(titleWithFeeling("Rap/Hip Hop playlist (Upbeat) · Viber", null)).toBe("Rap/Hip Hop playlist · Viber");
    expect(titleWithFeeling("Viber", "calm")).toBe("Viber");
  });
});

describe("soundsFor", () => {
  afterEach(() => clearIsrcCache());

  it("gives each song's energy by its Deezer id, leaving out songs that couldn't be measured", async () => {
    const deezer: DeezerFetch = async (path) => {
      const id = Number(path.split("/")[2]);
      return id === 3 ? { error: { message: "no data", code: 800 } } : { isrc: `USABC000000${id}` };
    };
    const lookup = lookupOf({ USABC0000001: feel(0.9), USABC0000002: feel(0.1) });

    const sounds = await soundsFor([1, 2, 3, 4, 2], deezer, lookup);

    expect(Object.fromEntries([...sounds].map(([id, sound]) => [id, sound.energy]))).toEqual({ 1: 0.9, 2: 0.1 });
  });

  it("passes on a ReccoBeats failure, so nothing claims an order it didn't measure", async () => {
    const deezer: DeezerFetch = async () => ({ isrc: "USABC0000001" });
    const down: FeelLookup = async () => {
      throw new Error("ReccoBeats answered 503");
    };
    await expect(soundsFor([1], deezer, down)).rejects.toThrow("503");
  });

  it("uses the codes the playlist already has and asks Deezer only for the rest", async () => {
    const asked: string[] = [];
    const deezer: DeezerFetch = async (path) => {
      asked.push(path);
      return { isrc: "USABC0000002" };
    };
    const lookup = lookupOf({ USABC0000001: feel(0.9), USABC0000002: feel(0.1) });
    const known = new Map([
      [1, "USABC0000001"],
      [3, "not a code"],
    ]);

    const sounds = await soundsFor([1, 2], deezer, lookup, { known });

    expect(asked).toEqual(["/track/2"]);
    expect(Object.fromEntries([...sounds].map(([id, sound]) => [id, sound.energy]))).toEqual({ 1: 0.9, 2: 0.1 });
  });

  it("measures the songs it has codes for when Deezer is too slow to send the rest", async () => {
    const hung: DeezerFetch = () => new Promise(() => {});
    const lookup = lookupOf({ USABC0000001: feel(0.7) });
    const started = Date.now();

    const sounds = await soundsFor([1, 20, 21], hung, lookup, { known: new Map([[1, "USABC0000001"]]), budgetMs: 50 });

    expect(Date.now() - started).toBeLessThan(1000);
    expect([...sounds.keys()]).toEqual([1]);
  });
});
