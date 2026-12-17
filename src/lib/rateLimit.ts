// Limits how fast one visitor can vote, so a script can't flood the shared votes.
//
// Visitors are told apart by a hash of their network address; the address
// itself is never stored. Each visitor gets a counter per one-minute window.

import { createHash } from "node:crypto";
import { upstashFromEnvironment, type RedisPipeline } from "./upstash";

export const VOTES_PER_MINUTE = 30;
/** Usage counts allow more, since one visit can make several playlists and votes. */
export const EVENTS_PER_MINUTE = 60;
/** Guesses at the stats page's key: plenty for a typo, far too few to guess a long key. */
export const STATS_TRIES_PER_MINUTE = 5;
/** Refine it requests that may go to Claude, per visitor: plenty for a person, few for a script. */
export const REFINES_PER_MINUTE = 10;
const WINDOW_SECONDS = 60;

export interface RateLimiter {
  /** True when this visitor may act now (and counts this action). */
  allow(visitor: string): Promise<boolean>;
}

/** Turns a network address into a short, one-way id, so raw addresses never reach storage. */
export function visitorId(address: string): string {
  return createHash("sha256").update(`voober:${address}`).digest("hex").slice(0, 32);
}

/** The visitor's address from request headers, as Vercel and most hosts pass it on. */
export function addressFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "unknown";
}

export function addressOf(request: Request): string {
  return addressFromHeaders(request.headers);
}

/** Counts in memory: enough for a laptop, where there's only one server. */
export function memoryRateLimiter(limit: number, now: () => number = Date.now): RateLimiter {
  const counts = new Map<string, number>();
  return {
    async allow(visitor) {
      const key = `${visitor}:${Math.floor(now() / 1000 / WINDOW_SECONDS)}`;
      const count = (counts.get(key) ?? 0) + 1;
      if (counts.size > 10_000) counts.clear();
      counts.set(key, count);
      return count <= limit;
    },
  };
}

/**
 * Counts in Redis, shared by every copy of the server Vercel runs. If the
 * database can't be reached, votes are let through rather than blocked: a
 * real person shouldn't lose a vote because of our outage.
 */
export function redisRateLimiter(
  pipeline: RedisPipeline,
  limit: number,
  now: () => number = Date.now,
  keyPrefix = "voober:vote-rate",
): RateLimiter {
  return {
    async allow(visitor) {
      const key = `${keyPrefix}:${visitor}:${Math.floor(now() / 1000 / WINDOW_SECONDS)}`;
      try {
        const [count] = await pipeline([
          ["INCR", key],
          ["EXPIRE", key, WINDOW_SECONDS * 2],
        ]);
        return Number(count) <= limit;
      } catch (error) {
        console.error("Rate check failed:", error instanceof Error ? error.message : error);
        return true;
      }
    },
  };
}

const pipeline = upstashFromEnvironment();
export const voteRateLimiter: RateLimiter = pipeline
  ? redisRateLimiter(pipeline, VOTES_PER_MINUTE)
  : memoryRateLimiter(VOTES_PER_MINUTE);
export const eventRateLimiter: RateLimiter = pipeline
  ? redisRateLimiter(pipeline, EVENTS_PER_MINUTE, Date.now, "viber:event-rate")
  : memoryRateLimiter(EVENTS_PER_MINUTE);
export const statsKeyRateLimiter: RateLimiter = pipeline
  ? redisRateLimiter(pipeline, STATS_TRIES_PER_MINUTE, Date.now, "viber:stats-rate")
  : memoryRateLimiter(STATS_TRIES_PER_MINUTE);
export const refineRateLimiter: RateLimiter = pipeline
  ? redisRateLimiter(pipeline, REFINES_PER_MINUTE, Date.now, "viber:refine-rate")
  : memoryRateLimiter(REFINES_PER_MINUTE);
