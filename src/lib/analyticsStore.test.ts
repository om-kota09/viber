import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fileAnalyticsStore, hashVisitor, redisAnalyticsStore, type AnalyticsStore } from "./analyticsStore";
import type { RedisCommand } from "./upstash";

/** A pretend Redis that understands the commands the analytics store sends. */
function fakeRedis() {
  const hashes = new Map<string, Map<string, number | string>>();
  const sets = new Map<string, Set<string>>();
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

describe("fileAnalyticsStore", () => {
  let folder = "";
  afterEach(async () => {
    if (folder) await rm(folder, { recursive: true, force: true });
  });

  it("keeps counts, visitors and first-seen days, with events arriving together", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "viber-analytics-"));
    await roundTrip(fileAnalyticsStore(path.join(folder, "nested", "analytics.json")));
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
