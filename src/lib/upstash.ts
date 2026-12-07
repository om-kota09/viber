// Talking to the Upstash Redis database through its REST API. Used for shared
// votes and for limiting how fast one visitor can vote.

export type RedisCommand = (string | number)[];

/** Sends commands to Upstash in one request and returns each command's result, in order. */
export type RedisPipeline = (commands: RedisCommand[]) => Promise<unknown[]>;

export function upstashPipeline(url: string, token: string, send: typeof fetch = fetch): RedisPipeline {
  return async (commands) => {
    const response = await send(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Vote database returned HTTP ${response.status}`);
    const results = (await response.json()) as { result?: unknown; error?: string }[];
    const failed = results.find((result) => result.error);
    if (failed) throw new Error(`Vote database error: ${failed.error}`);
    return results.map((result) => result.result);
  };
}

/**
 * The hosted database's address and key, or null on a laptop without one.
 * Upstash through Vercel's Marketplace names its settings KV_REST_API_*; set up
 * directly on Upstash they're UPSTASH_REDIS_REST_*. Either works.
 */
export function upstashFromEnvironment(): RedisPipeline | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? upstashPipeline(url, token) : null;
}
