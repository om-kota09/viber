// Keeps the anonymous usage counts on the server, the same way votes are kept:
// in Upstash Redis when hosted, in data/analytics.json on a laptop. Playlist
// timings (see latency.ts) are kept alongside them, a capped number per day.

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { addDays, type AnalyticsSnapshot, type EventKind } from "./analytics";
import {
  decodeLatencySample,
  encodeLatencySample,
  LATENCY_KEEP_DAYS,
  MAX_LATENCY_SAMPLES_PER_DAY,
  type LatencySample,
} from "./latency";
import { upstashFromEnvironment, type RedisPipeline } from "./upstash";

export interface AnalyticsStore {
  record(visitor: string, kind: EventKind, day: string): Promise<void>;
  read(days: string[]): Promise<AnalyticsSnapshot>;
  /** Keeps one playlist request's timings; only the newest MAX_LATENCY_SAMPLES_PER_DAY a day stay. */
  recordLatency(sample: LatencySample, day: string): Promise<void>;
  /** Every kept timing from those days. */
  readLatency(days: string[]): Promise<LatencySample[]>;
}

/** Hashes the browser's random id again, so what's stored can't be matched back to a browser. */
export function hashVisitor(browserId: string): string {
  return createHash("sha256").update(`viber-visitor:${browserId}`).digest("hex").slice(0, 32);
}

function emptySnapshot(): AnalyticsSnapshot {
  return { days: {}, firstSeen: {} };
}

/** What data/analytics.json holds: the counts, and each day's timings, newest first. */
interface SavedAnalytics extends AnalyticsSnapshot {
  latency: Record<string, string[]>;
}

function decodeAll(texts: unknown): LatencySample[] {
  const items = Array.isArray(texts) ? texts : [];
  return items.map((text) => decodeLatencySample(String(text))).filter((sample) => sample !== null);
}

/** Counts in a JSON file, for running Viber on one machine. */
export function fileAnalyticsStore(file: string): AnalyticsStore {
  // One write at a time, so two events at once can't overwrite each other.
  let pendingWrite: Promise<unknown> = Promise.resolve();

  async function load(): Promise<SavedAnalytics> {
    try {
      const saved = JSON.parse(await readFile(file, "utf8")) as Partial<SavedAnalytics>;
      return { days: saved.days ?? {}, firstSeen: saved.firstSeen ?? {}, latency: saved.latency ?? {} };
    } catch {
      return { ...emptySnapshot(), latency: {} };
    }
  }

  /** Reads the file, lets `change` edit it, and writes it back, one change at a time. */
  function update(change: (data: SavedAnalytics) => void): Promise<void> {
    const write = pendingWrite.then(async () => {
      const data = await load();
      change(data);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(data, null, 2));
    });
    pendingWrite = write.catch(() => undefined);
    return write;
  }

  function record(visitor: string, kind: EventKind, day: string): Promise<void> {
    return update((data) => {
      const activity = (data.days[day] ??= { counts: {}, visitors: [] });
      activity.counts[kind] = (activity.counts[kind] ?? 0) + 1;
      if (!activity.visitors.includes(visitor)) activity.visitors.push(visitor);
      data.firstSeen[visitor] ??= day;
    });
  }

  function recordLatency(sample: LatencySample, day: string): Promise<void> {
    return update((data) => {
      const kept = [encodeLatencySample(sample), ...(data.latency[day] ?? [])];
      data.latency[day] = kept.slice(0, MAX_LATENCY_SAMPLES_PER_DAY);
      const oldest = addDays(day, -LATENCY_KEEP_DAYS);
      for (const saved of Object.keys(data.latency)) if (saved < oldest) delete data.latency[saved];
    });
  }

  async function readLatency(days: string[]): Promise<LatencySample[]> {
    const data = await load();
    return days.flatMap((day) => decodeAll(data.latency[day]));
  }

  async function read(days: string[]): Promise<AnalyticsSnapshot> {
    const data = await load();
    const wanted = new Set(days);
    return {
      days: Object.fromEntries(Object.entries(data.days).filter(([day]) => wanted.has(day))),
      firstSeen: data.firstSeen,
    };
  }

  return { record, read, recordLatency, readLatency };
}

const FIRST_SEEN = "viber:first-seen";
/** Daily counts are kept long enough for a 30-day page with a week of follow-up, then dropped. */
const KEEP_DAYS_SECONDS = 120 * 24 * 60 * 60;

const LATENCY_KEEP_SECONDS = LATENCY_KEEP_DAYS * 24 * 60 * 60;

const eventsKey = (day: string) => `viber:events:${day}`;
const visitorsKey = (day: string) => `viber:visitors:${day}`;
const latencyKey = (day: string) => `viber:latency:${day}`;

/**
 * Counts in Upstash Redis: a hash of counters per day ("playlist" → 12), a set
 * of that day's hashed visitors, and one hash of the day each visitor was
 * first seen. Redis adds to counters one at a time, so nothing is lost when
 * events arrive together. Timings are a list per day, trimmed to the newest
 * MAX_LATENCY_SAMPLES_PER_DAY on every write.
 */
export function redisAnalyticsStore(pipeline: RedisPipeline): AnalyticsStore {
  async function record(visitor: string, kind: EventKind, day: string): Promise<void> {
    await pipeline([
      ["HINCRBY", eventsKey(day), kind, 1],
      ["EXPIRE", eventsKey(day), KEEP_DAYS_SECONDS],
      ["SADD", visitorsKey(day), visitor],
      ["EXPIRE", visitorsKey(day), KEEP_DAYS_SECONDS],
      ["HSETNX", FIRST_SEEN, visitor, day],
    ]);
  }

  async function read(days: string[]): Promise<AnalyticsSnapshot> {
    const results = await pipeline([
      ...days.flatMap((day) => [
        ["HGETALL", eventsKey(day)],
        ["SMEMBERS", visitorsKey(day)],
      ]),
      ["HGETALL", FIRST_SEEN],
    ]);
    const snapshot = emptySnapshot();
    days.forEach((day, index) => {
      const flatCounts = results[index * 2];
      const members = results[index * 2 + 1];
      const counts: Partial<Record<EventKind, number>> = {};
      const items = Array.isArray(flatCounts) ? flatCounts : [];
      for (let i = 0; i + 1 < items.length; i += 2) {
        counts[String(items[i]) as EventKind] = Number(items[i + 1]) || 0;
      }
      const visitors = Array.isArray(members) ? members.map(String) : [];
      if (items.length > 0 || visitors.length > 0) snapshot.days[day] = { counts, visitors };
    });
    const firstSeen = results[days.length * 2];
    const pairs = Array.isArray(firstSeen) ? firstSeen : [];
    for (let i = 0; i + 1 < pairs.length; i += 2) snapshot.firstSeen[String(pairs[i])] = String(pairs[i + 1]);
    return snapshot;
  }

  async function recordLatency(sample: LatencySample, day: string): Promise<void> {
    await pipeline([
      ["LPUSH", latencyKey(day), encodeLatencySample(sample)],
      ["LTRIM", latencyKey(day), 0, MAX_LATENCY_SAMPLES_PER_DAY - 1],
      ["EXPIRE", latencyKey(day), LATENCY_KEEP_SECONDS],
    ]);
  }

  async function readLatency(days: string[]): Promise<LatencySample[]> {
    if (days.length === 0) return [];
    const results = await pipeline(days.map((day) => ["LRANGE", latencyKey(day), 0, -1]));
    return results.flatMap(decodeAll);
  }

  return { record, read, recordLatency, readLatency };
}

function chooseStore(): AnalyticsStore {
  const pipeline = upstashFromEnvironment();
  if (pipeline) return redisAnalyticsStore(pipeline);
  // End-to-end tests point this elsewhere so they don't add to a laptop's own counts.
  return fileAnalyticsStore(process.env.ANALYTICS_FILE || path.join(process.cwd(), "data", "analytics.json"));
}

export const analyticsStore = chooseStore();
