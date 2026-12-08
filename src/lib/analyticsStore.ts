// Keeps the anonymous usage counts on the server, the same way votes are kept:
// in Upstash Redis when hosted, in data/analytics.json on a laptop.

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AnalyticsSnapshot, EventKind } from "./analytics";
import { upstashFromEnvironment, type RedisPipeline } from "./upstash";

export interface AnalyticsStore {
  record(visitor: string, kind: EventKind, day: string): Promise<void>;
  read(days: string[]): Promise<AnalyticsSnapshot>;
}

/** Hashes the browser's random id again, so what's stored can't be matched back to a browser. */
export function hashVisitor(browserId: string): string {
  return createHash("sha256").update(`viber-visitor:${browserId}`).digest("hex").slice(0, 32);
}

function emptySnapshot(): AnalyticsSnapshot {
  return { days: {}, firstSeen: {} };
}

/** Counts in a JSON file, for running Viber on one machine. */
export function fileAnalyticsStore(file: string): AnalyticsStore {
  // One write at a time, so two events at once can't overwrite each other.
  let pendingWrite: Promise<unknown> = Promise.resolve();

  async function load(): Promise<AnalyticsSnapshot> {
    try {
      const saved = JSON.parse(await readFile(file, "utf8")) as Partial<AnalyticsSnapshot>;
      return { days: saved.days ?? {}, firstSeen: saved.firstSeen ?? {} };
    } catch {
      return emptySnapshot();
    }
  }

  function record(visitor: string, kind: EventKind, day: string): Promise<void> {
    const write = pendingWrite.then(async () => {
      const data = await load();
      const activity = (data.days[day] ??= { counts: {}, visitors: [] });
      activity.counts[kind] = (activity.counts[kind] ?? 0) + 1;
      if (!activity.visitors.includes(visitor)) activity.visitors.push(visitor);
      data.firstSeen[visitor] ??= day;
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(data, null, 2));
    });
    pendingWrite = write.catch(() => undefined);
    return write;
  }

  async function read(days: string[]): Promise<AnalyticsSnapshot> {
    const data = await load();
    const wanted = new Set(days);
    return {
      days: Object.fromEntries(Object.entries(data.days).filter(([day]) => wanted.has(day))),
      firstSeen: data.firstSeen,
    };
  }

  return { record, read };
}

const FIRST_SEEN = "viber:first-seen";
/** Daily counts are kept long enough for a 30-day page with a week of follow-up, then dropped. */
const KEEP_DAYS_SECONDS = 120 * 24 * 60 * 60;

const eventsKey = (day: string) => `viber:events:${day}`;
const visitorsKey = (day: string) => `viber:visitors:${day}`;

/**
 * Counts in Upstash Redis: a hash of counters per day ("playlist" → 12), a set
 * of that day's hashed visitors, and one hash of the day each visitor was
 * first seen. Redis adds to counters one at a time, so nothing is lost when
 * events arrive together.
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

  return { record, read };
}

function chooseStore(): AnalyticsStore {
  const pipeline = upstashFromEnvironment();
  if (pipeline) return redisAnalyticsStore(pipeline);
  // End-to-end tests point this elsewhere so they don't add to a laptop's own counts.
  return fileAnalyticsStore(process.env.ANALYTICS_FILE || path.join(process.cwd(), "data", "analytics.json"));
}

export const analyticsStore = chooseStore();
