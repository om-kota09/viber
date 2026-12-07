// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import { useLikedSongs, useSavedPlaylists, useVotes } from "./library";

const song = {
  id: 1,
  title: "Where Is My Mind?",
  artist: "Pixies",
  album: "Surfer Rosa",
  artworkUrl: null,
  previewUrl: null,
  deezerUrl: "https://www.deezer.com/track/1",
  durationSeconds: 229,
  explicit: false,
};

beforeEach(() => {
  installMemoryStorage();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("saved playlists", () => {
  it("keep a name given on Saved when the playlist is updated after Trash or Redo", () => {
    const { result } = renderHook(() => useSavedPlaylists());
    let id = "";
    act(() => {
      id = result.current.save(null, "road trip · Calm", "15 listener playlists", [song]);
    });
    act(() => result.current.rename(id, "Drive Mix"));
    act(() => {
      result.current.save(id, "road trip · Calm", "15 listener playlists", [song, { ...song, id: 2 }]);
    });
    const [saved] = result.current.playlists;
    expect(saved.title).toBe("Drive Mix");
    expect(saved.songs).toHaveLength(2);
  });

  it("are saved under the name given when new", () => {
    const { result } = renderHook(() => useSavedPlaylists());
    act(() => {
      result.current.save(null, "gym hype · Upbeat", "15 listener playlists", [song]);
    });
    expect(result.current.playlists.map((playlist) => playlist.title)).toEqual(["gym hype · Upbeat"]);
  });
});

describe("votes", () => {
  it("undo only the failed song when a slow vote fails after a quicker one was saved", async () => {
    let failFirst: (response: Response) => void = () => {};
    const firstSave = new Promise<Response>((resolve) => (failFirst = resolve));
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(firstSave)
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => ({ votes: useVotes(), liked: useLikedSongs() }));

    let first: Promise<string | null> = Promise.resolve(null);
    await act(async () => {
      first = result.current.votes.setVote(song, "like");
      await result.current.votes.setVote({ ...song, id: 2, title: "Debaser" }, "like");
    });
    await act(async () => {
      failFirst(Response.json({ error: "Slow down a little." }, { status: 429 }));
      expect(await first).toBe("Slow down a little.");
    });

    expect(result.current.votes.votes).toEqual({ 2: "like" });
    expect(result.current.liked.map((liked) => liked.title)).toEqual(["Debaser"]);
  });
});
