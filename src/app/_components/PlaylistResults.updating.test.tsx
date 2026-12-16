// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecommendedTrack, VibePlaylist } from "@/lib/recommend";
import { NO_TUNING } from "@/lib/tune";
import PlaylistResults from "./PlaylistResults";
import { usePlaylist, type PlaylistStatus } from "./usePlaylist";

// The preview player, as a stand-in whose Stop and Skip can be watched, playing `player.playingId`.
const stop = vi.fn();
const skip = vi.fn();
const player = { playingId: null as number | null };
vi.mock("./usePreview", () => ({
  usePreview: () => ({
    playingId: player.playingId,
    playingAll: true,
    paused: false,
    audio: null,
    toggle: vi.fn(),
    playAll: vi.fn(),
    stop,
    skip,
    next: vi.fn(),
    previous: vi.fn(),
    pauseResume: vi.fn(),
    seek: vi.fn(),
  }),
}));

function song(id: number): RecommendedTrack {
  return {
    id,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    album: "Album",
    artworkUrl: null,
    previewUrl: `https://cdn.example/${id}.mp3`,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: 2,
    fitScore: 0.75,
    fitLabel: "Good fit",
    reason: "2 different listeners filed this under “late night drive”.",
  };
}

function playlistOf(tracks: number[], reserve: number[] = []): VibePlaylist {
  return {
    vibe: "late night drive",
    sourcePlaylistCount: 3,
    basedOn: "3 listener playlists",
    tracks: tracks.map(song),
    reserve: reserve.map(song),
    tuned: false,
  };
}

const shownSongs = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((row) => row.querySelector("bdi")?.textContent);

/** A song's Pin button, opening its More panel first if it's closed. */
function pinOf(title: string) {
  const more = screen.getByRole("button", { name: `More for ${title}` });
  if (more.getAttribute("aria-expanded") !== "true") fireEvent.click(more);
  return within(more.closest("li")!).getByRole("button", { name: /^Pin/ });
}

/**
 * The page around PlaylistResults: `status` plays the part of the hook's, and changes made on
 * screen (like pinned songs brought on screen) are kept until the next status, as a page does.
 */
function Page({ status, onRetry }: { status: PlaylistStatus; onRetry?: () => void }) {
  const [edited, setEdited] = useState<{ of: PlaylistStatus; playlist: VibePlaylist } | null>(null);
  const shown = useMemo(
    () => (edited?.of === status && status.kind === "done" ? { ...status, playlist: edited.playlist } : status),
    [edited, status],
  );
  return (
    <PlaylistResults
      status={shown}
      onChange={(playlist) => setEdited({ of: status, playlist })}
      emptyMessage={() => ""}
      onRetry={onRetry}
    />
  );
}

const scrollIntoView = vi.fn();
beforeEach(() => {
  stop.mockClear();
  skip.mockClear();
  player.playingId = null;
  window.localStorage.clear();
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView; // jsdom doesn't lay pages out, so it has none.
  // The results start far down the page, where a new search would bring them into view.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 5000 } as DOMRect);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PlaylistResults while Tune it or Refine it remakes the playlist", () => {
  it("keeps the songs, dimmed and out of reach, keeps playing and doesn't move the page", () => {
    const shown = playlistOf([1, 2]);
    const { rerender } = render(<Page status={{ kind: "done", playlist: shown }} />);
    const setStatus = (status: PlaylistStatus) => rerender(<Page status={status} />);
    act(() => setStatus({ kind: "done", playlist: shown, pending: { label: "Updating with 90s…" } }));

    const list = screen.getByRole("list");
    expect(list.getAttribute("aria-busy")).toBe("true");
    expect(list.hasAttribute("inert")).toBe(true);
    expect(shownSongs()).toEqual(["Song 1", "Song 2"]);
    expect(screen.getByText("Updating with 90s…")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Updating playlist…");
    expect(screen.getByRole("button", { name: /^Save/ })).toBeTruthy();
    expect(stop).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();

    act(() => setStatus({ kind: "done", playlist: playlistOf([90, 91]) }));
    expect(shownSongs()).toEqual(["Song 90", "Song 91"]);
    expect(screen.getByRole("list").hasAttribute("inert")).toBe(false);
    expect(screen.getByRole("status").textContent).toBe("Playlist ready: late night drive.");
    expect(stop).not.toHaveBeenCalled();
  });

  it("keeps pins on songs the new playlist still has, bringing them on screen, and says how many", () => {
    const shown = playlistOf([1, 2, 3]);
    const { rerender } = render(<Page status={{ kind: "done", playlist: shown }} />);
    const setStatus = (status: PlaylistStatus) => rerender(<Page status={status} />);
    for (const title of ["Song 1", "Song 2", "Song 3"]) fireEvent.click(pinOf(title));
    act(() => setStatus({ kind: "done", playlist: shown, pending: { label: "Updating with 90s…" } }));

    // Song 1 is still on screen, Song 3 only in the reserve, and Song 2 is gone.
    act(() => setStatus({ kind: "done", playlist: playlistOf([1, 90, 91], [3, 92]) }));
    expect(shownSongs()).toEqual(["Song 1", "Song 90", "Song 3"]);
    expect(screen.getByText("Kept 2 of your 3 pins; 1 no longer fits your settings.")).toBeTruthy();
    expect(pinOf("Song 3").getAttribute("aria-pressed")).toBe("true");
    expect(pinOf("Song 90").getAttribute("aria-pressed")).toBe("false");
  });

  it("moves the player off a playing song the new playlist left out", () => {
    player.playingId = 1;
    const shown = playlistOf([1, 2, 3]);
    const { rerender } = render(<Page status={{ kind: "done", playlist: shown }} />);
    const setStatus = (status: PlaylistStatus) => rerender(<Page status={status} />);
    act(() => setStatus({ kind: "done", playlist: shown, pending: { label: "Updating with 90s…" } }));
    expect(skip).not.toHaveBeenCalled();

    act(() => setStatus({ kind: "done", playlist: playlistOf([3, 90, 91]) }));
    // Song 2 (maybe lined up next) is let go first, then the playing Song 1 gives way.
    expect(skip.mock.calls).toEqual([[2], [1]]);
  });

  it("saves the remade playlist as a new save instead of replacing the earlier one", () => {
    const shown = playlistOf([1, 2]);
    const { rerender } = render(<Page status={{ kind: "done", playlist: shown }} />);
    const setStatus = (status: PlaylistStatus) => rerender(<Page status={status} />);
    fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    act(() => setStatus({ kind: "done", playlist: shown, pending: { label: "Updating with 90s…" } }));
    act(() => setStatus({ kind: "done", playlist: playlistOf([90, 91]) }));

    const save = screen.getByRole("button", { name: /^Save/ });
    expect(save.textContent).not.toMatch(/Update/);
    fireEvent.click(save);
    const saves = Object.values(JSON.parse(window.localStorage.getItem("voober.saved") ?? "{}"));
    expect(saves).toHaveLength(2);
  });

  it("clears pins for a brand-new search", () => {
    const shown = playlistOf([1, 2]);
    const { rerender } = render(<Page status={{ kind: "done", playlist: shown }} />);
    const setStatus = (status: PlaylistStatus) => rerender(<Page status={status} />);
    fireEvent.click(pinOf("Song 1"));
    act(() => setStatus({ kind: "loading", label: "Reading listener playlists…" }));
    act(() => setStatus({ kind: "done", playlist: playlistOf([1, 2]) }));
    expect(pinOf("Song 1").getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the old playlist with Try again when the remake fails", () => {
    const onRetry = vi.fn();
    const shown = playlistOf([1, 2]);
    const { rerender } = render(<Page status={{ kind: "done", playlist: shown }} onRetry={onRetry} />);
    const setStatus = (status: PlaylistStatus) => rerender(<Page status={status} onRetry={onRetry} />);
    const message = "Couldn't apply 90s right now. Your playlist is unchanged.";
    act(() => setStatus({ kind: "done", playlist: shown, pendingError: { message, retryable: true } }));

    expect(shownSongs()).toEqual(["Song 1", "Song 2"]);
    expect(screen.getByRole("list").hasAttribute("inert")).toBe(false);
    expect(screen.getByRole("status").textContent).toBe(message);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("PlaylistResults Undo after Refine it changes the settings", () => {
  /** A page with the real hook, which makes "late night drive" and shows its era. */
  function RefinePage() {
    const playlist = usePlaylist(NO_TUNING);
    return (
      <>
        <button type="button" onClick={() => playlist.load("vibe=late%20night%20drive", "Loading…")}>
          Make playlist
        </button>
        <p data-testid="era">{playlist.tuning.decade ?? "any"}</p>
        <PlaylistResults
          status={playlist.status}
          onChange={playlist.updatePlaylist}
          onRefine={playlist.refine}
          refineNote={playlist.refineNote}
          onRefineUndo={playlist.undoRefine}
          emptyMessage={() => ""}
        />
      </>
    );
  }

  it("brings back the songs and settings from before without asking the server again", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const nineties = new URLSearchParams(String(input).split("?")[1]).get("decade") === "1990";
      return Response.json(nineties ? playlistOf([90, 91]) : playlistOf([1, 2]));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<RefinePage />);
    fireEvent.click(screen.getByRole("button", { name: "Make playlist" }));
    await waitFor(() => expect(shownSongs()).toEqual(["Song 1", "Song 2"]));

    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "only 90s" } });
    fireEvent.submit(screen.getByLabelText("Refine it").closest("form")!);
    await waitFor(() => expect(shownSongs()).toEqual(["Song 90", "Song 91"]));
    expect(screen.getByTestId("era").textContent).toBe("1990");
    const requests = fetchMock.mock.calls.length;

    fireEvent.click(within(screen.getByLabelText("Refine it").closest("form")!).getByRole("button", { name: "Undo" }));
    expect(shownSongs()).toEqual(["Song 1", "Song 2"]);
    expect(screen.getByTestId("era").textContent).toBe("any");
    expect(fetchMock.mock.calls.length).toBe(requests);
    expect(screen.getByText("Brought back the playlist from before.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Refine it")));
  });

  it("brings back pins the refined playlist had to drop", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const nineties = new URLSearchParams(String(input).split("?")[1]).get("decade") === "1990";
        return Response.json(nineties ? playlistOf([90, 91]) : playlistOf([1, 2]));
      }),
    );
    render(<RefinePage />);
    fireEvent.click(screen.getByRole("button", { name: "Make playlist" }));
    await waitFor(() => expect(shownSongs()).toEqual(["Song 1", "Song 2"]));
    fireEvent.click(pinOf("Song 1"));

    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "only 90s" } });
    fireEvent.submit(screen.getByLabelText("Refine it").closest("form")!);
    await waitFor(() => expect(shownSongs()).toEqual(["Song 90", "Song 91"]));
    fireEvent.click(within(screen.getByLabelText("Refine it").closest("form")!).getByRole("button", { name: "Undo" }));
    expect(shownSongs()).toEqual(["Song 1", "Song 2"]);
    expect(pinOf("Song 1").getAttribute("aria-pressed")).toBe("true");
    expect(pinOf("Song 2").getAttribute("aria-pressed")).toBe("false");
  });
});
