import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fileAnalyticsStore, hashVisitor, redisAnalyticsStore, type AnalyticsStore } from "./analyticsStore";
import { MAX_LATENCY_SAMPLES_PER_DAY, type LatencySample } from "./latency";
import type { RedisCommand } from "./upstash";

/** A pretend Redis that understands the commands the analytics store sends. */
function fakeRedis() {
  const hashes = new Map<string, Map<string, number | string>>();
  const sets = new Map<string, Set<string>>();
  const lists = new Map<string, string[]>();
  const hash = (key: string) => hashes.get(key) ?? hashes.set(key, new Map()).get(key)!;
  const set = (key: string) => sets.get(key) ?? sets.set(key, new Set()).get(key)!;
  return async (commands: RedisCommand[]) =>
    commands.map(([name, key, field, value]) => {
      const k = String(key);
      switch (name) {
        case "HINCRBY": {
          const next = Number(hash(k).get(String(field)) ?? 0) + Number(value);
          hash(k).set(String(field), next);
          return next;
        }
        case "HSETNX":
          if (hash(k).has(String(field))) return 0;
          hash(k).set(String(field), String(value));
          return 1;
        case "HGETALL":
          return [...(hashes.get(k) ?? [])].flatMap(([f, v]) => [f, String(v)]);
        case "SADD":
          set(k).add(String(field));
          return 1;
        case "SMEMBERS":
          return [...(sets.get(k) ?? [])];
        case "LPUSH": {
          const list = [String(field), ...(lists.get(k) ?? [])];
          lists.set(k, list);
          return list.length;
        }
        case "LTRIM":
          // Only the form the store sends: keep items `field` to `value`, inclusive.
          lists.set(k, (lists.get(k) ?? []).slice(Number(field), Number(value) + 1));
          return "OK";
        case "LRANGE":
          return [...(lists.get(k) ?? [])];
        case "EXPIRE":
          return 1;
        default:
          throw new Error(`unknown command ${name}`);
      }
    });
}

/** The same behaviour whichever store keeps the counts. */
async function roundTrip(store: AnalyticsStore) {
  await Promise.all([
    store.record("a", "playlist", "2026-12-06"),
    store.record("a", "playlist", "2026-12-07"),
    store.record("a", "save", "2026-12-07"),
    store.record("b", "visit", "2026-12-07"),
  ]);
  const snapshot = await store.read(["2026-12-07"]);
  expect(Object.keys(snapshot.days)).toEqual(["2026-12-07"]);
  expect(snapshot.days["2026-12-07"].counts).toEqual({ playlist: 1, save: 1, visit: 1 });
  expect([...snapshot.days["2026-12-07"].visitors].sort()).toEqual(["a", "b"]);
  // First seen stays the earliest day, even after later visits.
  expect(snapshot.firstSeen).toEqual({ a: "2026-12-06", b: "2026-12-07" });
}

/** A sample whose whole request took `total` ms. */
function timing(total: number): LatencySample {
  return { search: 1, tracks: 2, features: 0, votes: 0.5, scoring: 3, total };
}

/** Timings come back per day, and only the newest MAX_LATENCY_SAMPLES_PER_DAY are kept. */
async function latencyRoundTrip(store: AnalyticsStore) {
  await store.recordLatency(timing(7), "2026-12-06");
  for (let total = 1; total <= MAX_LATENCY_SAMPLES_PER_DAY + 5; total++) {
    await store.recordLatency(timing(total), "2026-12-07");
  }
  const today = await store.readLatency(["2026-12-07"]);
  expect(today).toHaveLength(MAX_LATENCY_SAMPLES_PER_DAY);
  // The five oldest went; the newest stayed.
  expect(Math.min(...today.map((sample) => sample.total))).toBe(6);
  expect(Math.max(...today.map((sample) => sample.total))).toBe(MAX_LATENCY_SAMPLES_PER_DAY + 5);
  expect(today[0]).toEqual(timing(MAX_LATENCY_SAMPLES_PER_DAY + 5));
  expect(await store.readLatency(["2026-12-06"])).toEqual([timing(7)]);
  expect(await store.readLatency(["2026-12-05"])).toEqual([]);
}

describe("fileAnalyticsStore", () => {
  let folder = "";
  afterEach(async () => {
    if (folder) await rm(folder, { recursive: true, force: true });
  });

  it("keeps counts, visitors and first-seen days, with events arriving together", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "viber-analytics-"));
    await roundTrip(fileAnalyticsStore(path.join(folder, "nested", "analytics.json")));
  });

  it("keeps at most a day's worth of playlist timings, without losing the counts", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "viber-analytics-"));
    const store = fileAnalyticsStore(path.join(folder, "analytics.json"));
    await store.record("a", "playlist", "2026-12-07");
    await latencyRoundTrip(store);
    expect((await store.read(["2026-12-07"])).days["2026-12-07"].counts).toEqual({ playlist: 1 });
  });

  it("drops timings from days long gone", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "viber-analytics-"));
    const store = fileAnalyticsStore(path.join(folder, "analytics.json"));
    await store.recordLatency(timing(5), "2026-10-01");
    await store.recordLatency(timing(6), "2026-12-07");
    expect(await store.readLatency(["2026-10-01", "2026-12-07"])).toEqual([timing(6)]);
  });

  it("reads nothing from a file that isn't there yet", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "viber-analytics-"));
    expect(await fileAnalyticsStore(path.join(folder, "none.json")).read(["2026-12-07"])).toEqual({
      days: {},
      firstSeen: {},
    });
  });
});

describe("redisAnalyticsStore", () => {
  it("keeps counts, visitors and first-seen days", async () => {
    await roundTrip(redisAnalyticsStore(fakeRedis()));
  });

  it("keeps at most a day's worth of playlist timings", async () => {
    await latencyRoundTrip(redisAnalyticsStore(fakeRedis()));
  });

  it("trims and expires each day's timings on every write", async () => {
    const sent: RedisCommand[] = [];
    await redisAnalyticsStore(async (commands) => {
      sent.push(...commands);
      return commands.map(() => 1);
    }).recordLatency(timing(9), "2026-12-07");
    expect(sent).toEqual([
      ["LPUSH", "viber:latency:2026-12-07", "1,2,0,0.5,3,9"],
      ["LTRIM", "viber:latency:2026-12-07", 0, MAX_LATENCY_SAMPLES_PER_DAY - 1],
      ["EXPIRE", "viber:latency:2026-12-07", 35 * 24 * 60 * 60],
    ]);
  });

  it("sets every daily key to expire, so old days don't pile up", async () => {
    const sent: RedisCommand[] = [];
    await redisAnalyticsStore(async (commands) => {
      sent.push(...commands);
      return commands.map(() => 1);
    }).record("a", "like", "2026-12-07");
    const expiring = sent.filter(([name]) => name === "EXPIRE").map(([, key]) => key);
    expect(expiring).toEqual(["viber:events:2026-12-07", "viber:visitors:2026-12-07"]);
  });
});

describe("hashVisitor", () => {
  it("is stable for one browser, different between browsers, and hides the id", () => {
    expect(hashVisitor("abc")).toBe(hashVisitor("abc"));
    expect(hashVisitor("abc")).not.toBe(hashVisitor("abd"));
    expect(hashVisitor("abc")).not.toContain("abc");
    expect(hashVisitor("abc")).toHaveLength(32);
  });
});
