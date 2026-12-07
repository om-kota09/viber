import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cacheLifetime,
  fetchDeezer,
  freshPreview,
  searchWords,
  previewExpired,
  searchArtists,
  searchSongs,
  withCache,
  type DeezerFetch,
} from "./deezer";

function result(id: number, title: string, artist: string, readable = true) {
  return { id, title, readable, artist: { id: id * 10, name: artist }, album: { title: "", cover_small: `art${id}` } };
}

describe("searchSongs", () => {
  it("returns playable songs once each, with title, artist and artwork", async () => {
    let requested = "";
    const deezer: DeezerFetch = async (path) => {
      requested = path;
      return {
        data: [
          result(1, "Nightcall", "Kavinsky"),
          result(2, "Nightcall", "Kavinsky"),
          result(3, "Nightcall (Live)", "Kavinsky", false),
          result(4, "Nightcall", "London Grammar"),
        ],
      };
    };

    const songs = await searchSongs("  nightcall ", deezer);

    expect(requested).toContain("q=nightcall&");
    expect(songs).toEqual([
      { id: 1, title: "Nightcall", artist: "Kavinsky", artworkUrl: "art1" },
      { id: 4, title: "Nightcall", artist: "London Grammar", artworkUrl: "art4" },
    ]);
  });

  it("reports a Deezer error instead of returning nothing", async () => {
    const deezer: DeezerFetch = async () => ({ error: { message: "Quota limit exceeded" } });
    await expect(searchSongs("x", deezer)).rejects.toThrow("Quota limit exceeded");
  });
});

describe("searchArtists", () => {
  it("returns each artist's name, fan count and picture", async () => {
    const deezer: DeezerFetch = async () => ({
      data: [{ id: 7, name: "Frank Ocean", nb_fan: 5000000, picture_small: "pic7" }, { id: 8, name: "Frank", picture_small: "https://cdn-images.dzcdn.net/images/artist//56x56.jpg" }],
    });

    expect(await searchArtists("frank", deezer)).toEqual([
      { id: 7, name: "Frank Ocean", fans: 5000000, artworkUrl: "pic7" },
      { id: 8, name: "Frank", fans: 0, artworkUrl: null },
    ]);
  });
});

describe("fetchDeezer", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits and tries again when Deezer says to slow down", async () => {
    vi.useFakeTimers();
    const answers = [{ error: { code: 4, message: "Quota limit exceeded" } }, { data: ["ok"] }];
    const fakeFetch = vi.fn(async () => new Response(JSON.stringify(answers.shift())));
    vi.stubGlobal("fetch", fakeFetch);

    const result = fetchDeezer("/genre");
    await vi.runAllTimersAsync();

    expect(await result).toEqual({ data: ["ok"] });
    expect(fakeFetch).toHaveBeenCalledTimes(2);
  });

  it("treats a search its firewall turns away as finding nothing, but not other refusals", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<HTML>Access Denied</HTML>", { status: 403 })));
    expect(await fetchDeezer("/search/playlist?q=alert(1)-test-only")).toEqual({ data: [] });
    await expect(fetchDeezer("/playlist/123/tracks?test-only")).rejects.toThrow("HTTP 403");
  });
});

describe("previewExpired", () => {
  const link = (exp: number) => `https://cdnt-preview.dzcdn.net/a.mp3?hdnea=exp=${exp}~acl=/a.mp3*~hmac=x`;

  it("spots links past (or within a minute of) their expiry time", () => {
    expect(previewExpired(link(1000), 2000)).toBe(true);
    expect(previewExpired(link(2030), 2000)).toBe(true);
    expect(previewExpired(link(2900), 2000)).toBe(false);
  });

  it("treats links without an expiry as fine", () => {
    expect(previewExpired("https://example.com/a.mp3", 2000)).toBe(false);
  });
});

describe("freshPreview", () => {
  it("asks Deezer for the song again and returns its new preview link", async () => {
    let asked = "";
    const deezer: DeezerFetch = async (path) => {
      asked = path;
      return { id: 5, preview: "https://cdnt-preview.dzcdn.net/new.mp3" };
    };
    expect(await freshPreview(5, deezer)).toBe("https://cdnt-preview.dzcdn.net/new.mp3");
    expect(asked).toBe("/track/5");
  });

  it("returns null for a song without a preview or one Deezer no longer has, and reports Deezer errors", async () => {
    expect(await freshPreview(5, async () => ({ id: 5, preview: "" }))).toBeNull();
    expect(await freshPreview(5, async () => ({ error: { message: "no data", code: 800 } }))).toBeNull();
    await expect(freshPreview(5, async () => ({ error: { message: "Quota limit exceeded", code: 4 } }))).rejects.toThrow(
      "Quota limit exceeded",
    );
  });
});

describe("withCache", () => {
  function countingDeezer(answer: (path: string) => unknown = (path) => ({ data: [path] })) {
    const calls: string[] = [];
    const fetcher: DeezerFetch = async (path) => {
      calls.push(path);
      return answer(path);
    };
    return { fetcher, calls };
  }

  it("reuses an answer until it's 10 minutes old, then asks again", async () => {
    let time = 0;
    const { fetcher, calls } = countingDeezer();
    const cached = withCache(fetcher, { now: () => time });

    await cached("/search/playlist?q=drive");
    time += 9 * 60_000;
    expect(await cached("/search/playlist?q=drive")).toEqual({ data: ["/search/playlist?q=drive"] });
    expect(calls).toHaveLength(1);

    time += 2 * 60_000;
    await cached("/search/playlist?q=drive");
    expect(calls).toHaveLength(2);
  });

  it("never reuses single songs, whose preview links expire", async () => {
    const { fetcher, calls } = countingDeezer();
    const cached = withCache(fetcher, { now: () => 0 });
    await cached("/track/5");
    await cached("/track/5");
    expect(calls).toEqual(["/track/5", "/track/5"]);
    expect(cacheLifetime("/album/7")).toBeGreaterThan(cacheLifetime("/playlist/7/tracks"));
  });

  it("shares one call between identical requests made at the same moment", async () => {
    const { fetcher, calls } = countingDeezer();
    const cached = withCache(fetcher, { now: () => 0 });
    const [first, second] = await Promise.all([cached("/genre"), cached("/genre")]);
    expect(first).toEqual(second);
    expect(calls).toHaveLength(1);
  });

  it("doesn't remember Deezer's errors or failed requests", async () => {
    let fail = true;
    const { fetcher, calls } = countingDeezer(() => (fail ? { error: { code: 4 } } : { data: [] }));
    const cached = withCache(fetcher, { now: () => 0 });
    await cached("/genre");
    fail = false;
    expect(await cached("/genre")).toEqual({ data: [] });
    expect(calls).toHaveLength(2);

    const broken = withCache(async () => Promise.reject(new Error("offline")), { now: () => 0 });
    await expect(broken("/genre")).rejects.toThrow("offline");
    await expect(broken("/genre")).rejects.toThrow("offline");
  });

  it("forgets the oldest answers when it's full", async () => {
    const { fetcher, calls } = countingDeezer();
    const cached = withCache(fetcher, { now: () => 0, maxAnswers: 2 });
    await cached("/a");
    await cached("/b");
    await cached("/c");
    await cached("/a");
    expect(calls).toEqual(["/a", "/b", "/c", "/a"]);
  });
});

describe("searchWords", () => {
  it("leaves out angle brackets, which Deezer's firewall turns away, and keeps everything else", () => {
    expect(searchWords("<script>alert(1)</script>")).toBe("script alert(1) /script");
    expect(searchWords("  late night   drive ")).toBe("late night drive");
    expect(searchWords("r&b slow jams")).toBe("r&b slow jams");
    expect(searchWords("夜のドライブ 🚗")).toBe("夜のドライブ 🚗");
    expect(searchWords("<>")).toBe("");
  });
});
