import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fileVoteStore, redisVoteStore, type VoteStore } from "./feedbackStore";
import { upstashPipeline } from "./upstash";

/** A pretend Upstash that understands the two commands VooBer sends, through its /pipeline endpoint. */
function fakeUpstash() {
  const hashes = new Map<string, Map<string, number>>();
  const requests: { url: string; auth: string | null }[] = [];
  const send = (async (url: string, init: RequestInit) => {
    requests.push({ url, auth: new Headers(init.headers).get("Authorization") });
    const commands = JSON.parse(String(init.body)) as (string | number)[][];
    const results = commands.map(([name, key, field, by]) => {
      const hash = hashes.get(String(key)) ?? new Map<string, number>();
      hashes.set(String(key), hash);
      if (name === "HINCRBY") {
        const value = (hash.get(String(field)) ?? 0) + Number(by);
        hash.set(String(field), value);
        return { result: value };
      }
      if (name === "HGETALL") return { result: [...hash].flatMap(([f, v]) => [f, String(v)]) };
      return { error: `unknown command ${name}` };
    });
    return new Response(JSON.stringify(results));
  }) as typeof fetch;
  return { send, requests };
}

/** The same behaviour whichever store keeps the votes. */
async function votesRoundTrip(store: VoteStore) {
  await store.record(1, "Kavinsky", null, "like");
  await store.record(1, "Kavinsky", null, "like");
  await store.record(2, "Kavinsky", null, "dislike");
  await store.record(2, "Kavinsky", "dislike", "like");
  await store.record(3, "M83", null, "dislike");
  await store.record(3, "M83", "dislike", null);

  const totals = await store.read();
  expect(totals.songs["1"]).toEqual({ likes: 2, dislikes: 0 });
  expect(totals.songs["2"]).toEqual({ likes: 1, dislikes: 0 });
  expect(totals.songs["3"] ?? { likes: 0, dislikes: 0 }).toEqual({ likes: 0, dislikes: 0 });
  expect(totals.artists["kavinsky"]).toEqual({ likes: 3, dislikes: 0 });
}

describe("redisVoteStore", () => {
  it("counts, moves and takes back votes", async () => {
    const upstash = fakeUpstash();
    await votesRoundTrip(redisVoteStore(upstashPipeline("https://example.upstash.io", "secret", upstash.send)));
    expect(upstash.requests.every((r) => r.url === "https://example.upstash.io/pipeline")).toBe(true);
    expect(upstash.requests.every((r) => r.auth === "Bearer secret")).toBe(true);
  });

  it("reports a database error instead of losing the vote silently", async () => {
    const failing = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
    await expect(redisVoteStore(upstashPipeline("https://x", "t", failing)).record(1, "A", null, "like")).rejects.toThrow(
      "503",
    );
  });
});

describe("fileVoteStore", () => {
  let folder = "";
  afterEach(async () => {
    if (folder) await rm(folder, { recursive: true, force: true });
  });

  it("counts, moves and takes back votes", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "voober-votes-"));
    await votesRoundTrip(fileVoteStore(path.join(folder, "feedback.json")));
  });
});
