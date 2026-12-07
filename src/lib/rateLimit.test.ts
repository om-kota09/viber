import { describe, expect, it } from "vitest";
import { addressOf, memoryRateLimiter, redisRateLimiter, visitorId } from "./rateLimit";
import type { RedisPipeline } from "./upstash";

describe("memoryRateLimiter", () => {
  it("lets a visitor act up to the limit each minute, then again next minute", async () => {
    let time = 0;
    const limiter = memoryRateLimiter(3, () => time);
    const tries = [];
    for (let i = 0; i < 4; i++) tries.push(await limiter.allow("a"));
    expect(tries).toEqual([true, true, true, false]);
    expect(await limiter.allow("b")).toBe(true);

    time += 60_000;
    expect(await limiter.allow("a")).toBe(true);
  });
});

describe("redisRateLimiter", () => {
  it("counts in the database and blocks past the limit", async () => {
    const counts = new Map<string, number>();
    const pipeline: RedisPipeline = async (commands) =>
      commands.map(([name, key]) => {
        if (name !== "INCR") return 1;
        const count = (counts.get(String(key)) ?? 0) + 1;
        counts.set(String(key), count);
        return count;
      });
    const limiter = redisRateLimiter(pipeline, 2, () => 0);
    expect([await limiter.allow("a"), await limiter.allow("a"), await limiter.allow("a")]).toEqual([true, true, false]);
  });

  it("lets votes through when the database is down", async () => {
    const down: RedisPipeline = async () => {
      throw new Error("unreachable");
    };
    expect(await redisRateLimiter(down, 1).allow("a")).toBe(true);
  });
});

describe("visitors", () => {
  it("are told apart by a one-way hash, never the raw address", () => {
    const id = visitorId("203.0.113.7");
    expect(id).not.toContain("203.0.113.7");
    expect(id).toBe(visitorId("203.0.113.7"));
    expect(id).not.toBe(visitorId("203.0.113.8"));
  });

  it("are found from the address the host passes on", () => {
    const request = new Request("https://viberapp.vercel.app", {
      headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
    });
    expect(addressOf(request)).toBe("203.0.113.7");
    expect(addressOf(new Request("https://viberapp.vercel.app"))).toBe("unknown");
  });
});
