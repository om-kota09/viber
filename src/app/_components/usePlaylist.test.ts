// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VibePlaylist } from "@/lib/recommend";
import { NO_TUNING } from "@/lib/tune";
import { usePlaylist } from "./usePlaylist";

function playlistFor(vibe: string): VibePlaylist {
  return {
    vibe,
    sourcePlaylistCount: 3,
    basedOn: "3 listener playlists",
    tracks: [],
    reserve: [],
    tuned: false,
  };
}

/** A fake /api/playlist that answers with the vibe it was asked for, and remembers every request. */
function fakeServer(delayFor: (query: URLSearchParams) => number = () => 0) {
  const asked: URLSearchParams[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const query = new URLSearchParams(String(input).split("?")[1]);
    asked.push(query);
    const delay = delayFor(query);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    return new Response(JSON.stringify(playlistFor(query.get("vibe") ?? "")));
  });
  vi.stubGlobal("fetch", fetchMock);
  return asked;
}

beforeEach(() => {
  window.history.replaceState(null, "", "/vibe?v=late%20night%20drive");
  document.title = "“late night drive” playlist · Viber";
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("usePlaylist on a page whose link makes the playlist", () => {
  it("puts a refinement into the address and the tab title", async () => {
    const asked = fakeServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    act(() => result.current.refine("calmer"));
    await waitFor(() => expect(result.current.status.kind).toBe("done"));
    expect(asked.at(-1)?.get("feel")).toBe("calm");
    expect(window.location.search).toBe("?v=late%20night%20drive&feel=calm");
    expect(document.title).toBe("“late night drive” playlist (Calm) · Viber");
    expect(result.current.refineNote).toBe("Applied: calmer songs.");
  });

  it("leaves the address to the page's own router when the page is moving to a new search", async () => {
    fakeServer();
    const { result } = renderHook(() => usePlaylist({ ...NO_TUNING, feeling: "sad" }));
    // The page has asked its router for /vibe?v=gym%20hype&feel=sad, which hasn't landed yet.
    await act(() => result.current.load("vibe=gym%20hype", "Loading…", result.current.tunedLink("/vibe?v=gym%20hype")));
    expect(window.location.search).toBe("?v=late%20night%20drive");
    const status = result.current.status;
    expect(status.kind === "done" && status.link).toBe("/vibe?v=gym%20hype&feel=sad");
  });

  it("makes one request for several quick Tune it changes, with the last of them", async () => {
    vi.useFakeTimers();
    const asked = fakeServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    const before = asked.length;
    act(() => result.current.changeTuning({ ...NO_TUNING, feeling: "upbeat" }));
    act(() => result.current.changeTuning({ ...NO_TUNING, feeling: "happy" }));
    act(() => result.current.changeTuning({ ...NO_TUNING, feeling: "sad" }));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(asked.length - before).toBe(1);
    expect(asked.at(-1)?.get("feel")).toBe("sad");
  });

  it("shows only the newest answer when an older, slower one arrives later", async () => {
    vi.useFakeTimers();
    fakeServer((query) => (query.get("vibe") === "slow" ? 500 : 10));
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    act(() => {
      void result.current.load("vibe=slow", "Loading…");
      void result.current.load("vibe=fast", "Loading…");
    });
    await act(() => vi.advanceTimersByTimeAsync(1000));
    const status = result.current.status;
    expect(status.kind === "done" && status.playlist.vibe).toBe("fast");
  });

  it("asks again in plain words, without a request, when nothing was understood", async () => {
    const asked = fakeServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    const before = asked.length;
    act(() => result.current.refine("more like a movie"));
    expect(asked.length).toBe(before);
    expect(result.current.refineNote).toContain("Didn't understand “more like a movie”");
  });
});

describe("usePlaylist on a page without a link (Liked songs)", () => {
  it("never touches the address", async () => {
    fakeServer();
    const { result } = renderHook(() => usePlaylist());
    await act(() => result.current.load("seeds=1,2", "Loading…"));
    act(() => result.current.refine("calmer"));
    await waitFor(() => expect(result.current.status.kind).toBe("done"));
    expect(window.location.search).toBe("?v=late%20night%20drive");
    const status = result.current.status;
    expect(status.kind === "done" && status.link).toBeUndefined();
  });
});

describe("usePlaylist when the answer isn't Viber's own", () => {
  it("says something went wrong, not to check the connection, for a hosting error page", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>504 Gateway Timeout</html>", { status: 504 }));
    const { result } = renderHook(() => usePlaylist());
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    // A timeout may well work next time, so the page offers Try again.
    expect(result.current.status).toEqual({ kind: "error", message: "Something went wrong. Try again.", retryable: true });
  });
});

describe("usePlaylist refining with the blocked-artist list full", () => {
  it("says which artists couldn't be blocked instead of claiming it applied them", async () => {
    fakeServer();
    const ten = Array.from({ length: 10 }, (_, index) => `Artist ${index}`);
    const { result } = renderHook(() => usePlaylist({ ...NO_TUNING, blockedArtists: ten }));
    await act(() => result.current.load("vibe=gym%20hype", "Loading…"));

    act(() => result.current.refine("no Drake"));
    expect(result.current.refineNote).toBe(
      "Can't block “Drake”: up to 10 artists can be blocked. Unblock one in Tune it first.",
    );

    act(() => result.current.refine("calmer, no Drake, no Artist 3"));
    expect(result.current.refineNote).toBe(
      "Applied: calmer songs, no songs by “Artist 3”. Can't block “Drake”: up to 10 artists can be blocked. Unblock one in Tune it first.",
    );
    await waitFor(() => expect(result.current.status.kind).toBe("done"));
    expect(result.current.tuning.blockedArtists).toEqual(ten);
    expect(result.current.tuning.feeling).toBe("calm");
  });
});

describe("usePlaylist refining with two of a one-at-a-time setting", () => {
  it("says which one it left out instead of claiming it applied both", async () => {
    fakeServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=gym%20hype", "Loading…"));

    act(() => result.current.refine("80s and 90s"));
    expect(result.current.refineNote).toBe(
      "Applied: only the 90s. Left out “only the 80s”: Tune it keeps one era, genre, feeling and popularity at a time.",
    );
    await waitFor(() => expect(result.current.status.kind).toBe("done"));
    expect(result.current.tuning.decade).toBe(1990);
  });
});

describe("usePlaylist when a request fails", () => {
  it("lets a dropped connection or a failing server be tried again, asking for the same playlist", async () => {
    const answers = [
      () => Promise.reject(new TypeError("Failed to fetch")),
      () => Promise.resolve(Response.json({ error: "Deezer is busy." }, { status: 503 })),
      () => Promise.resolve(Response.json(playlistFor("late night drive"))),
    ];
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        asked.push(String(input));
        return answers.shift()!();
      }),
    );
    const { result } = renderHook(() => usePlaylist(NO_TUNING));

    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    expect(result.current.status).toEqual({
      kind: "error",
      message: "Couldn't reach Viber. Check your connection and try again.",
      retryable: true,
    });

    await act(async () => result.current.retry());
    expect(result.current.status).toEqual({ kind: "error", message: "Deezer is busy.", retryable: true });

    await act(async () => result.current.retry());
    expect(result.current.status.kind).toBe("done");
    expect(new Set(asked)).toEqual(new Set(["/api/playlist?vibe=late%20night%20drive"]));
  });

  it("doesn't offer to try again what the server turned down, like words it can't use", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "That vibe is too long." }, { status: 400 })));
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=x", "Loading…"));
    expect(result.current.status).toEqual({ kind: "error", message: "That vibe is too long.", retryable: false });
  });
});
