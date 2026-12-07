// Keeps everyone's votes on the server.
//
// Hosted (Vercel), votes go to an Upstash Redis database, because hosted
// servers don't keep files between requests. On a laptop with no database
// set up, they go to data/feedback.json instead.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyVote, artistKey, emptyFeedback, type FeedbackTotals, type Tally, type Vote } from "./feedback";
import { upstashFromEnvironment, type RedisPipeline } from "./upstash";

export interface VoteStore {
  read(): Promise<FeedbackTotals>;
  record(trackId: number, artist: string, from: Vote | null, to: Vote | null): Promise<void>;
}

/** Votes in a JSON file, for running Viber on one machine. */
export function fileVoteStore(file: string): VoteStore {
  // Votes are written one at a time so two clicks at once can't overwrite each other.
  let pendingWrite: Promise<unknown> = Promise.resolve();

  async function read(): Promise<FeedbackTotals> {
    try {
      const saved = JSON.parse(await readFile(file, "utf8")) as Partial<FeedbackTotals>;
      return { songs: saved.songs ?? {}, artists: saved.artists ?? {} };
    } catch {
      return emptyFeedback();
    }
  }

  function record(trackId: number, artist: string, from: Vote | null, to: Vote | null): Promise<void> {
    const write = pendingWrite.then(async () => {
      const updated = applyVote(await read(), trackId, artist, from, to);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(updated, null, 2));
    });
    pendingWrite = write.catch(() => undefined);
    return write;
  }

  return { read, record };
}

// Kept from the app's earlier name, VooBer, so the shared votes already in the
// database still count after the rename back to Viber.
const SONG_VOTES = "voober:song-votes";
const ARTIST_VOTES = "voober:artist-votes";
const FIELD = { like: "likes", dislike: "dislikes" } as const;

/**
 * Votes in Upstash Redis, through its REST API. Each tally is a counter in a
 * hash ("123:likes" → 4), and Redis adds to counters one at a time, so votes
 * arriving together can't overwrite each other.
 */
export function redisVoteStore(pipeline: RedisPipeline): VoteStore {
  /** Turns HGETALL's [field, value, field, value…] into tallies keyed by song or artist. */
  function tallies(flat: unknown): Record<string, Tally> {
    const result: Record<string, Tally> = {};
    const items = Array.isArray(flat) ? flat : [];
    for (let i = 0; i + 1 < items.length; i += 2) {
      const field = String(items[i]);
      const split = field.lastIndexOf(":");
      const key = field.slice(0, split);
      const kind = field.slice(split + 1);
      if (kind !== "likes" && kind !== "dislikes") continue;
      const tally = (result[key] ??= { likes: 0, dislikes: 0 });
      // A take-back racing ahead of its vote could dip below zero for a moment.
      tally[kind] = Math.max(0, Number(items[i + 1]) || 0);
    }
    return result;
  }

  async function read(): Promise<FeedbackTotals> {
    const [songs, artists] = await pipeline([
      ["HGETALL", SONG_VOTES],
      ["HGETALL", ARTIST_VOTES],
    ]);
    return { songs: tallies(songs), artists: tallies(artists) };
  }

  async function record(trackId: number, artist: string, from: Vote | null, to: Vote | null): Promise<void> {
    const commands: (string | number)[][] = [];
    for (const [vote, change] of [
      [from, -1],
      [to, 1],
    ] as const) {
      if (!vote) continue;
      commands.push(["HINCRBY", SONG_VOTES, `${trackId}:${FIELD[vote]}`, change]);
      commands.push(["HINCRBY", ARTIST_VOTES, `${artistKey(artist)}:${FIELD[vote]}`, change]);
    }
    if (commands.length > 0) await pipeline(commands);
  }

  return { read, record };
}

function chooseStore(): VoteStore {
  const pipeline = upstashFromEnvironment();
  return pipeline ? redisVoteStore(pipeline) : fileVoteStore(path.join(process.cwd(), "data", "feedback.json"));
}

const store = chooseStore();

/** Everyone's votes; a database hiccup means no votes this time, not a broken playlist. */
export async function readFeedback(): Promise<FeedbackTotals> {
  try {
    return await store.read();
  } catch (error) {
    console.error("Reading votes failed:", error instanceof Error ? error.message : error);
    return emptyFeedback();
  }
}

export function recordVote(trackId: number, artist: string, from: Vote | null, to: Vote | null): Promise<void> {
  return store.record(trackId, artist, from, to);
}
