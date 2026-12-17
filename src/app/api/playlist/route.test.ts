import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyFeedback } from "@/lib/feedback";

const fakes = vi.hoisted(() => ({
  /** Work the route asked to do after answering, run by the test when it wants. */
  afterwards: [] as (() => unknown)[],
  recordLatency: vi.fn(async () => undefined),
  fetchDeezer: vi.fn(async (path: string): Promise<unknown> => {
    throw new Error(`unexpected ${path}`);
  }),
}));

vi.mock("next/server", () => ({ after: (work: () => unknown) => fakes.afterwards.push(work) }));
vi.mock("@/lib/deezer", async (original) => ({
  ...(await original<typeof import("@/lib/deezer")>()),
  fetchDeezer: fakes.fetchDeezer,
}));
vi.mock("@/lib/feedbackStore", () => ({ readFeedback: async () => emptyFeedback() }));
vi.mock("@/lib/analyticsStore", () => ({
  analyticsStore: { recordLatency: fakes.recordLatency },
}));

const { GET } = await import("./route");

function song(id: number) {
  return {
    id,
    title: `Song ${id}`,
    duration: 200,
    rank: 1000,
    preview: "",
    link: `https://www.deezer.com/track/${id}`,
    artist: { name: `Artist ${id}` },
    album: { id, title: `Album ${id}` },
  };
}

/** Deezer with two "rain" playlists, or a failing one. */
function deezerWorks() {
  fakes.fetchDeezer.mockImplementation(async (path: string) => {
    if (path.startsWith("/search/playlist")) {
      return { data: [10, 11].map((id) => ({ id, title: "rain", nb_tracks: 20 })) };
    }
    return { data: [song(1), song(2), song(3)] };
  });
}

async function runAfterwards() {
  await Promise.all(fakes.afterwards.splice(0).map((work) => work()));
}

beforeEach(() => {
  fakes.afterwards.length = 0;
  fakes.recordLatency.mockClear();
  deezerWorks();
});

describe("GET /api/playlist timing", () => {
  it("sends a Server-Timing header with every stage", async () => {
    const response = await GET(new Request("http://localhost/api/playlist?vibe=rain"));
    expect(response.status).toBe(200);
    const header = response.headers.get("Server-Timing") ?? "";
    for (const stage of ["search", "tracks", "features", "votes", "scoring", "total"]) {
      expect(header).toMatch(new RegExp(`(^|, )${stage};dur=\\d+(\\.\\d)?;desc="[^"]+"`));
    }
  });

  it("keeps the timings after answering, with no id or vibe in them", async () => {
    await GET(new Request("http://localhost/api/playlist?vibe=rain"));
    expect(fakes.recordLatency).not.toHaveBeenCalled();
    await runAfterwards();
    expect(fakes.recordLatency).toHaveBeenCalledTimes(1);
    const [sample, day] = fakes.recordLatency.mock.calls[0] as unknown as [Record<string, number>, string];
    expect(Object.keys(sample).sort()).toEqual(["features", "scoring", "search", "total", "tracks", "votes"]);
    expect(Object.values(sample).every((ms) => typeof ms === "number" && ms >= 0)).toBe(true);
    expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it.each([["Sec-GPC"], ["DNT"]])("keeps nothing when the browser sends %s", async (header) => {
    const response = await GET(new Request("http://localhost/api/playlist?vibe=rain", { headers: { [header]: "1" } }));
    expect(response.headers.get("Server-Timing")).toContain("total;dur=");
    await runAfterwards();
    expect(fakes.recordLatency).not.toHaveBeenCalled();
  });

  it("times failed builds in the header but doesn't keep them", async () => {
    fakes.fetchDeezer.mockImplementation(async () => {
      throw new Error("Deezer is down");
    });
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await GET(new Request("http://localhost/api/playlist?vibe=rain"));
    expect(response.status).toBe(502);
    expect(response.headers.get("Server-Timing")).toContain("search;dur=");
    await runAfterwards();
    expect(fakes.recordLatency).not.toHaveBeenCalled();
    quiet.mockRestore();
  });

  it("answers bad requests without timing them", async () => {
    const response = await GET(new Request("http://localhost/api/playlist?vibe="));
    expect(response.status).toBe(400);
    expect(response.headers.get("Server-Timing")).toBeNull();
  });
});
