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

/** /api/refine on a server without a Claude key: the page reads the words itself. */
function noClaude() {
  return Response.json({ by: "rules", reason: "no-key" });
}

/** A fake /api/playlist that answers with the vibe it was asked for, and remembers every request. */
function fakeServer(delayFor: (query: URLSearchParams) => number = () => 0) {
  const asked: URLSearchParams[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input) === "/api/refine") return noClaude();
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
    await act(() => result.current.refine("calmer"));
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
    await act(() => result.current.refine("more like a movie"));
    expect(asked.length).toBe(before);
    expect(result.current.refineNote).toContain("Didn't understand “more like a movie”");
  });
});

describe("usePlaylist on a page without a link (Liked songs)", () => {
  it("never touches the address", async () => {
    fakeServer();
    const { result } = renderHook(() => usePlaylist());
    await act(() => result.current.load("seeds=1,2", "Loading…"));
    await act(() => result.current.refine("calmer"));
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

    await act(() => result.current.refine("no Drake"));
    expect(result.current.refineNote).toBe(
      "Can't block “Drake”: up to 10 artists can be blocked. Unblock one in Tune it first.",
    );

    await act(() => result.current.refine("calmer, no Drake, no Artist 3"));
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

    await act(() => result.current.refine("80s and 90s"));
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

describe("usePlaylist remaking a playlist on screen with Tune it or Refine it", () => {
  const song = (id: number) => ({
    id,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    album: "Album",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: 2,
    fitScore: 0.75,
    fitLabel: "Good fit" as const,
    reason: "Found in 2 listener playlists",
  });

  /**
   * A fake /api/playlist whose songs depend on the era asked for (Song 1-2 for any, Song 90-91
   * for the 90s), after `delay` ms, answering `failWith` instead while it's set, and counting requests.
   */
  function songsServer() {
    const server = { asked: [] as URLSearchParams[], failWith: null as number | null, delay: 0 };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input) === "/api/refine") return noClaude();
        const query = new URLSearchParams(String(input).split("?")[1]);
        server.asked.push(query);
        if (server.delay > 0) await new Promise((resolve) => setTimeout(resolve, server.delay));
        if (server.failWith) return Response.json({ error: "Deezer is busy." }, { status: server.failWith });
        const first = query.get("decade") === "1990" ? 90 : 1;
        return Response.json({ ...playlistFor("late night drive"), tracks: [song(first), song(first + 1)] });
      }),
    );
    return server;
  }

  const shownIds = (status: ReturnType<typeof usePlaylist>["status"]) =>
    status.kind === "done" ? status.playlist.tracks.map((track) => track.id) : [];

  it("keeps the songs on screen with a note of what's changing, never the loading view", async () => {
    vi.useFakeTimers();
    const server = songsServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    server.delay = 10;
    const kinds: string[] = [];

    act(() => result.current.changeTuning({ ...NO_TUNING, decade: 1990 }));
    await act(() => vi.advanceTimersByTimeAsync(600));
    kinds.push(result.current.status.kind);
    const pending = result.current.status;
    expect(pending.kind === "done" && pending.pending).toEqual({ label: "Updating with 90s…" });
    expect(shownIds(pending)).toEqual([1, 2]);
    expect(result.current.updating).toBe(true);
    expect(result.current.busy).toBe(false);

    await act(() => vi.advanceTimersByTimeAsync(10));
    kinds.push(result.current.status.kind);
    expect(kinds).toEqual(["done", "done"]);
    expect(shownIds(result.current.status)).toEqual([90, 91]);
    expect(result.current.updating).toBe(false);
  });

  it("keeps the old songs and settings when the remake fails, and Try again asks for it again", async () => {
    vi.useFakeTimers();
    const server = songsServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));

    server.failWith = 502;
    act(() => result.current.changeTuning({ ...NO_TUNING, decade: 1990 }));
    expect(result.current.tuning.decade).toBe(1990);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    const failed = result.current.status;
    expect(failed.kind).toBe("done");
    expect(shownIds(failed)).toEqual([1, 2]);
    expect(failed.kind === "done" && failed.pendingError).toEqual({
      message: "Couldn't apply 90s right now. Your playlist is unchanged.",
      retryable: true,
    });
    // Tune it goes back to the settings that made the playlist on screen, and so does the address.
    expect(result.current.tuning.decade).toBeNull();
    expect(window.location.search).toBe("?v=late%20night%20drive");

    server.failWith = null;
    await act(async () => result.current.retry());
    expect(server.asked.at(-1)?.get("decade")).toBe("1990");
    expect(shownIds(result.current.status)).toEqual([90, 91]);
    expect(result.current.tuning.decade).toBe(1990);
  });

  it("keeps a newer Tune it change in the panel when the remake before it fails", async () => {
    vi.useFakeTimers();
    const server = songsServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));

    server.failWith = 502;
    server.delay = 300;
    act(() => result.current.changeTuning({ ...NO_TUNING, feeling: "calm" }));
    await act(() => vi.advanceTimersByTimeAsync(600)); // The calm remake is on its way...
    act(() => result.current.changeTuning({ ...NO_TUNING, decade: 1990 })); // ...when 90s is picked.
    await act(() => vi.advanceTimersByTimeAsync(300)); // The calm remake fails.
    expect(result.current.tuning.decade).toBe(1990);

    server.failWith = null;
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(shownIds(result.current.status)).toEqual([90, 91]);
    expect(result.current.tuning).toEqual({ ...NO_TUNING, decade: 1990 });
    expect(window.location.search).toBe("?v=late%20night%20drive&decade=1990");
  });

  it("drops a failed remake's Try again once the playlist is changed on screen", async () => {
    vi.useFakeTimers();
    const server = songsServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));

    server.failWith = 502;
    act(() => result.current.changeTuning({ ...NO_TUNING, decade: 1990 }));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    const failed = result.current.status;
    expect(failed.kind === "done" && failed.pendingError).toBeTruthy();

    // A Trash: the playlist on screen loses a song.
    if (failed.kind !== "done") throw new Error("expected a playlist");
    act(() => result.current.updatePlaylist({ ...failed.playlist, tracks: failed.playlist.tracks.slice(1) }));
    const edited = result.current.status;
    expect(shownIds(edited)).toEqual([2]);
    expect(edited.kind === "done" && edited.pendingError).toBeFalsy();
    expect(edited.kind === "done" && edited.link).toBe(failed.link);
  });

  it("still shows the loading view for a brand-new search", async () => {
    songsServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    act(() => void result.current.load("vibe=gym%20hype", "Reading listener playlists…"));
    expect(result.current.status).toEqual({ kind: "loading", label: "Reading listener playlists…" });
    expect(result.current.busy).toBe(true);
    await waitFor(() => expect(result.current.status.kind).toBe("done"));
  });

  it("Undo after Refine it brings back the playlist and settings from before, without a request", async () => {
    const server = songsServer();
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    const before = result.current.status;

    await act(() => result.current.refine("only 90s"));
    await waitFor(() => expect(shownIds(result.current.status)).toEqual([90, 91]));
    expect(window.location.search).toBe("?v=late%20night%20drive&decade=1990");
    const requests = server.asked.length;

    act(() => result.current.undoRefine?.());
    expect(server.asked.length).toBe(requests);
    expect(result.current.status.kind === "done" && result.current.status.playlist).toBe(
      before.kind === "done" && before.playlist,
    );
    expect(result.current.tuning).toEqual(NO_TUNING);
    expect(window.location.search).toBe("?v=late%20night%20drive");
    expect(result.current.refineNote).toBe("Brought back the playlist from before.");
    expect(result.current.undoRefine).toBeUndefined();
  });
});

describe("usePlaylist refining when the server has Claude", () => {
  const claudePlan = {
    reset: false,
    skipGenres: [],
    onlyGenre: "unchanged",
    blockArtists: [],
    decade: "unchanged",
    cleanOnly: "unchanged",
    originalsOnly: "unchanged",
    mix: "unchanged",
    feeling: "calm",
    notUnderstood: [],
  };

  /** /api/refine answering with `refineAnswer`, and /api/playlist with the vibe asked for. */
  function claudeServer(refineAnswer: unknown) {
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        asked.push(String(input));
        if (String(input) === "/api/refine") return Response.json(refineAnswer);
        return Response.json(playlistFor("late night drive"));
      }),
    );
    return asked;
  }

  it("applies Claude's reading of words the rule-based parser doesn't know, and says so quietly", async () => {
    claudeServer({ by: "claude", plan: claudePlan });
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    await act(() => result.current.refine("nothing too loud"));
    expect(result.current.refineNote).toBe("Applied: calmer songs. Understood by Claude.");
    await waitFor(() => expect(result.current.status.kind).toBe("done"));
    expect(result.current.tuning.feeling).toBe("calm");
  });

  it("reads the words itself, exactly as before, when Claude's answer doesn't check out", async () => {
    claudeServer({ by: "claude", plan: { ...claudePlan, feeling: "furious" } });
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    await act(() => result.current.refine("calmer"));
    expect(result.current.refineNote).toBe("Applied: calmer songs.");
  });

  it("drops a reading that arrives after a new search", async () => {
    let answerRefine: (response: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) =>
        String(input) === "/api/refine"
          ? new Promise<Response>((resolve) => (answerRefine = resolve))
          : Promise.resolve(Response.json(playlistFor("gym hype"))),
      ),
    );
    const { result } = renderHook(() => usePlaylist(NO_TUNING));
    await act(() => result.current.load("vibe=late%20night%20drive", "Loading…"));
    let refining: Promise<void> = Promise.resolve();
    act(() => {
      refining = result.current.refine("calmer");
    });
    await act(() => result.current.load("vibe=gym%20hype", "Loading…"));
    await act(async () => {
      answerRefine(Response.json({ by: "claude", plan: claudePlan }));
      await refining;
    });
    expect(result.current.tuning).toEqual(NO_TUNING);
    expect(result.current.refineNote).toBe("");
  });
});
