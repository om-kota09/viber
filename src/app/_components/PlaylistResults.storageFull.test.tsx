// @vitest-environment jsdom
// Its own file: once storage refuses a write, the library remembers it for the rest of the visit.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VibePlaylist } from "@/lib/recommend";
import { installMemoryStorage } from "@/test/memoryStorage";
import PlaylistResults from "./PlaylistResults";

const playlist: VibePlaylist = {
  vibe: "road trip",
  sourcePlaylistCount: 3,
  basedOn: "3 listener playlists",
  tracks: [
    {
      id: 1,
      title: "Song 1",
      artist: "Artist 1",
      album: "Album",
      artworkUrl: null,
      previewUrl: null,
      deezerUrl: "https://www.deezer.com/track/1",
      durationSeconds: 200,
      explicit: false,
      playlistHits: 2,
      fitScore: 0.75,
      fitLabel: "Good fit",
      reason: "2 different listeners filed this under “road trip”.",
    },
  ],
  reserve: [],
  tuned: false,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PlaylistResults when the browser won't store anything", () => {
  it("says a save and a like last this visit only, instead of claiming they're kept", async () => {
    // What a full (or blocked) localStorage does on every write.
    const storage = installMemoryStorage();
    storage.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    render(<PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />);

    fireEvent.click(screen.getByRole("button", { name: "💾 Save playlist" }));
    expect(screen.getByText(/^Saved “road trip” for this visit only\./)).toBeTruthy();
    expect(screen.queryByText("Saved “road trip”. Find it under Saved.")).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Like/ }));
    });
    expect(screen.getByText(/so it'll leave Liked songs when you close this tab\.$/)).toBeTruthy();
  });

  it("doesn't promise a disliked song stays out of new playlists", async () => {
    const storage = installMemoryStorage();
    storage.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    render(<PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Dislike/ }));
    });
    expect(screen.queryByText(/It won't come back in your new playlists/)).toBeNull();
    expect(screen.getByText(/so it can come back in new playlists after you close this tab\.$/)).toBeTruthy();
  });
});
