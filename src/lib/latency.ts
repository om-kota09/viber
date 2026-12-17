// How long making a playlist takes, split into the parts that wait on other
// services and the part Viber does itself. Each /api/playlist request is timed,
// the times are sent back in a Server-Timing header (browser dev tools show it
// under Network → Timing), and a capped number of them per day are kept so
// /stats can show the typical (p50) and slow (p95) times. A sample is only
// durations: nothing about who asked or what they asked for.

import type { DeezerFetch } from "./deezer";
import type { FeelLookup } from "./feelings";

export const LATENCY_STAGES = ["search", "tracks", "features", "votes", "scoring", "total"] as const;
export type LatencyStage = (typeof LATENCY_STAGES)[number];

export const LATENCY_STAGE_LABELS: Record<LatencyStage, string> = {
  search: "Deezer playlist search",
  tracks: "Deezer track fetch",
  features: "Audio features (ReccoBeats)",
  votes: "Reading votes",
  scoring: "Scoring and variety (MMR)",
  total: "Whole request",
};

/** Milliseconds spent in each stage of one request. */
export type LatencySample = Record<LatencyStage, number>;

/** The stages that wait on something else; `scoring` is whatever time is left over. */
type WaitingStage = Exclude<LatencyStage, "scoring" | "total">;

/** At most this many requests are kept per day; the newest replace the oldest. */
export const MAX_LATENCY_SAMPLES_PER_DAY = 300;
/** Samples older than this are dropped. */
export const LATENCY_KEEP_DAYS = 35;
/** How many days /stats looks back over for p50 and p95. */
export const LATENCY_WINDOW_DAYS = 7;

const roundTenth = (ms: number) => Math.round(Math.max(0, ms) * 10) / 10;

/** Which stage a Deezer call belongs to: searches, or loading songs (playlists, artists, tracks). */
export function deezerStage(path: string): WaitingStage {
  return path.startsWith("/search") ? "search" : "tracks";
}

export interface LatencyTrace {
  /** Runs `work`, counting the time it takes toward `stage`. */
  time<T>(stage: WaitingStage, work: () => Promise<T>): Promise<T>;
  /** The same Deezer fetcher, with each call timed as a search or a track fetch. */
  deezer(fetcher: DeezerFetch): DeezerFetch;
  /** The same audio-features lookup, timed as `features`. */
  features(lookup: FeelLookup): FeelLookup;
  /** The time so far in each stage. */
  finish(): LatencySample;
}

/**
 * Starts timing one request. Calls in one stage often run at once (ten playlists
 * load together), so a stage's time is how long at least one of its calls was
 * running, not the calls' times added up. `scoring` is the time when nothing
 * was being waited on: ranking, variety (MMR) and the rest of Viber's own work.
 * The clock can be replaced in tests.
 */
export function startLatencyTrace(clock: () => number = () => performance.now()): LatencyTrace {
  const startedAt = clock();
  const busy: Record<WaitingStage | "any", number> = { search: 0, tracks: 0, features: 0, votes: 0, any: 0 };
  const running: Record<WaitingStage | "any", number> = { search: 0, tracks: 0, features: 0, votes: 0, any: 0 };
  const since: Record<WaitingStage | "any", number> = { search: 0, tracks: 0, features: 0, votes: 0, any: 0 };

  function begin(key: WaitingStage | "any") {
    if (running[key]++ === 0) since[key] = clock();
  }
  function end(key: WaitingStage | "any") {
    if (--running[key] === 0) busy[key] += clock() - since[key];
  }
  /** Time for a stage, including a call still running when the trace finishes. */
  function elapsed(key: WaitingStage | "any", now: number) {
    return busy[key] + (running[key] > 0 ? now - since[key] : 0);
  }

  async function time<T>(stage: WaitingStage, work: () => Promise<T>): Promise<T> {
    begin(stage);
    begin("any");
    try {
      return await work();
    } finally {
      end(stage);
      end("any");
    }
  }

  return {
    time,
    deezer: (fetcher) => (path) => time(deezerStage(path), () => fetcher(path)),
    features: (lookup) => (isrcs) => time("features", () => lookup(isrcs)),
    finish() {
      const now = clock();
      const total = now - startedAt;
      return {
        search: roundTenth(elapsed("search", now)),
        tracks: roundTenth(elapsed("tracks", now)),
        features: roundTenth(elapsed("features", now)),
        votes: roundTenth(elapsed("votes", now)),
        scoring: roundTenth(total - elapsed("any", now)),
        total: roundTenth(total),
      };
    },
  };
}

/** The Server-Timing header for a sample: `search;dur=120.5;desc="Deezer playlist search", …`. */
export function serverTimingHeader(sample: LatencySample): string {
  return LATENCY_STAGES.map((stage) => `${stage};dur=${sample[stage]};desc="${LATENCY_STAGE_LABELS[stage]}"`).join(
    ", ",
  );
}

/** True when the request asks not to be tracked (Global Privacy Control or Do Not Track). */
export function requestDeclinesTracking(headers: Headers): boolean {
  return headers.get("sec-gpc") === "1" || headers.get("dnt") === "1";
}

/** A sample as stored: its numbers in LATENCY_STAGES order, joined by commas. */
export function encodeLatencySample(sample: LatencySample): string {
  return LATENCY_STAGES.map((stage) => sample[stage]).join(",");
}

/** A stored sample read back, or null if it isn't one. */
export function decodeLatencySample(text: string): LatencySample | null {
  const numbers = text.split(",").map(Number);
  if (numbers.length !== LATENCY_STAGES.length || numbers.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return Object.fromEntries(LATENCY_STAGES.map((stage, index) => [stage, numbers[index]])) as LatencySample;
}

/**
 * The value `p` percent of the numbers are at or below (nearest rank): with 20
 * numbers, p95 is the 19th smallest. 0 for no numbers.
 */
export function percentile(numbers: readonly number[], p: number): number {
  if (numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const rank = Math.ceil((Math.min(100, Math.max(0, p)) / 100) * sorted.length);
  return sorted[Math.max(0, rank - 1)];
}

export interface LatencySummary {
  /** How many requests the percentiles come from. */
  count: number;
  stages: Record<LatencyStage, { p50: number; p95: number }>;
}

/** p50 and p95 for each stage across the samples. */
export function summarizeLatency(samples: readonly LatencySample[]): LatencySummary {
  const stages = Object.fromEntries(
    LATENCY_STAGES.map((stage) => {
      const times = samples.map((sample) => sample[stage]);
      return [stage, { p50: percentile(times, 50), p95: percentile(times, 95) }];
    }),
  ) as LatencySummary["stages"];
  return { count: samples.length, stages };
}
