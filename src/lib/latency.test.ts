import { describe, expect, it } from "vitest";
import type { SongFeel } from "./feelings";
import {
  decodeLatencySample,
  deezerStage,
  encodeLatencySample,
  percentile,
  requestDeclinesTracking,
  serverTimingHeader,
  startLatencyTrace,
  summarizeLatency,
  type LatencySample,
} from "./latency";

/** A clock the test moves by hand. */
function fakeClock() {
  let now = 1000;
  return { read: () => now, advance: (ms: number) => (now += ms) };
}

/** A promise the test settles by hand, with a moment to let awaiting code run. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => (resolve = settle));
  return { promise, resolve };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("percentile", () => {
  it("picks the nearest rank", () => {
    const twenty = Array.from({ length: 20 }, (_, index) => index + 1);
    expect(percentile(twenty, 50)).toBe(10);
    expect(percentile(twenty, 95)).toBe(19);
    expect(percentile(twenty, 100)).toBe(20);
  });

  it("doesn't care about order, and leaves the numbers as they were", () => {
    const numbers = [300, 100, 200];
    expect(percentile(numbers, 50)).toBe(200);
    expect(numbers).toEqual([300, 100, 200]);
  });

  it("handles one number, none, and out-of-range percents", () => {
    expect(percentile([42], 50)).toBe(42);
    expect(percentile([42], 95)).toBe(42);
    expect(percentile([], 95)).toBe(0);
    expect(percentile([1, 2, 3], 0)).toBe(1);
    expect(percentile([1, 2, 3], 150)).toBe(3);
  });

  it("puts p95 on the slow tail, not the average", () => {
    const mostlyFast = [...Array.from({ length: 95 }, () => 100), 5000, 5000, 5000, 5000, 5000];
    expect(percentile(mostlyFast, 50)).toBe(100);
    expect(percentile(mostlyFast, 95)).toBe(100);
    expect(percentile(mostlyFast, 96)).toBe(5000);
  });
});

describe("summarizeLatency", () => {
  it("gives p50 and p95 for every stage", () => {
    const samples: LatencySample[] = Array.from({ length: 20 }, (_, index) => ({
      search: index + 1,
      tracks: 10 * (index + 1),
      features: 0,
      votes: 1,
      scoring: 2,
      total: 100 * (index + 1),
    }));
    const summary = summarizeLatency(samples);
    expect(summary.count).toBe(20);
    expect(summary.stages.search).toEqual({ p50: 10, p95: 19 });
    expect(summary.stages.tracks).toEqual({ p50: 100, p95: 190 });
    expect(summary.stages.features).toEqual({ p50: 0, p95: 0 });
    expect(summary.stages.total).toEqual({ p50: 1000, p95: 1900 });
  });

  it("is all zeros with nothing timed yet", () => {
    const summary = summarizeLatency([]);
    expect(summary.count).toBe(0);
    expect(summary.stages.total).toEqual({ p50: 0, p95: 0 });
  });
});

describe("startLatencyTrace", () => {
  it("times each stage, and counts calls running together once", async () => {
    const clock = fakeClock();
    const trace = startLatencyTrace(clock.read);

    const search = deferred<unknown>();
    const searching = trace.deezer(() => search.promise)("/search/playlist?q=rain");
    clock.advance(100);
    search.resolve({});
    await searching;

    // Two playlists load together for 300 ms: 300 ms of track fetching, not 600.
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    const fetcher = (path: string) => (path.includes("/1/") ? first.promise : second.promise);
    const loading = Promise.all([trace.deezer(fetcher)("/playlist/1/tracks"), trace.deezer(fetcher)("/playlist/2/tracks")]);
    clock.advance(200);
    first.resolve({});
    await settle();
    clock.advance(100);
    second.resolve({});
    await loading;

    clock.advance(50); // Viber's own work: nothing being waited on.
    const features = deferred<Map<string, SongFeel>>();
    const feeling = trace.features(() => features.promise)(["GBAYE0000001"]);
    clock.advance(80);
    features.resolve(new Map());
    await feeling;
    clock.advance(20);

    expect(trace.finish()).toEqual({ search: 100, tracks: 300, features: 80, votes: 0, scoring: 70, total: 550 });
  });

  it("counts time toward a stage even when its call fails", async () => {
    const clock = fakeClock();
    const trace = startLatencyTrace(clock.read);
    const failing = trace.time("votes", async () => {
      clock.advance(40);
      throw new Error("database down");
    });
    await expect(failing).rejects.toThrow("database down");
    expect(trace.finish()).toMatchObject({ votes: 40, scoring: 0, total: 40 });
  });

  it("keeps waiting stages apart from scoring when they overlap each other", async () => {
    const clock = fakeClock();
    const trace = startLatencyTrace(clock.read);
    const votes = deferred<unknown>();
    const search = deferred<unknown>();
    const both = Promise.all([trace.time("votes", () => votes.promise), trace.deezer(() => search.promise)("/search/track")]);
    clock.advance(60);
    votes.resolve({});
    await settle();
    clock.advance(40);
    search.resolve({});
    await both;
    // 100 ms of waiting in all, so none of it is scoring, though the stages add up to 160.
    expect(trace.finish()).toEqual({ search: 100, tracks: 0, features: 0, votes: 60, scoring: 0, total: 100 });
  });
});

describe("deezerStage", () => {
  it("tells searches from song loading", () => {
    expect(deezerStage("/search/playlist?q=rain")).toBe("search");
    expect(deezerStage("/search/track?q=x")).toBe("search");
    expect(deezerStage("/playlist/5/tracks?limit=100")).toBe("tracks");
    expect(deezerStage("/artist/3/top?limit=10")).toBe("tracks");
  });
});

describe("serverTimingHeader", () => {
  it("names every stage with its time and a description", () => {
    const header = serverTimingHeader({ search: 120.5, tracks: 300, features: 0, votes: 4.2, scoring: 15, total: 440 });
    expect(header.split(", ")).toEqual([
      'search;dur=120.5;desc="Deezer playlist search"',
      'tracks;dur=300;desc="Deezer track fetch"',
      'features;dur=0;desc="Audio features (ReccoBeats)"',
      'votes;dur=4.2;desc="Reading votes"',
      'scoring;dur=15;desc="Scoring and variety (MMR)"',
      'total;dur=440;desc="Whole request"',
    ]);
  });
});

describe("encodeLatencySample", () => {
  it("round-trips, and refuses anything that isn't a sample", () => {
    const sample = { search: 1.5, tracks: 2, features: 0, votes: 0.1, scoring: 3, total: 9 };
    expect(decodeLatencySample(encodeLatencySample(sample))).toEqual(sample);
    expect(decodeLatencySample("1,2,3")).toBeNull();
    expect(decodeLatencySample("1,2,3,4,5,x")).toBeNull();
    expect(decodeLatencySample("1,2,3,4,5,-6")).toBeNull();
  });
});

describe("requestDeclinesTracking", () => {
  it("honours Global Privacy Control and Do Not Track", () => {
    expect(requestDeclinesTracking(new Headers({ "Sec-GPC": "1" }))).toBe(true);
    expect(requestDeclinesTracking(new Headers({ DNT: "1" }))).toBe(true);
    expect(requestDeclinesTracking(new Headers({ DNT: "0" }))).toBe(false);
    expect(requestDeclinesTracking(new Headers())).toBe(false);
  });
});
