// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VibePlaylist } from "@/lib/recommend";
import { installMemoryStorage } from "@/test/memoryStorage";
import { track } from "./analytics";
import { useSavedPlaylists } from "./library";
import PlaylistResults from "./PlaylistResults";
import { clearSongSounds } from "./useSongSounds";

const emptyTuned: VibePlaylist = {
  vibe: "夜のドライブ",
  sourcePlaylistCount: 4,
  basedOn: "4 listener playlists",
  tracks: [],
  reserve: [],
  tuned: true,
};

afterEach(() => {
  cleanup();
  // The energy shape's answers last the tab; each test starts with none.
  clearSongSounds();
});

/**
 * A song's row, found by its title link (each row's buttons also say the title, for screen
 * readers). The link's name goes on to say it opens on Deezer.
 */
const rowOf = (title: string) =>
  screen.getByRole("link", { name: (name) => name.startsWith(`${title} (`) || name.startsWith(`${title}, `) }).closest("li")!;

/** A song's More button. */
const moreOf = (title: string) => within(rowOf(title)).getByRole("button", { name: `More for ${title}` });

/** A button under a song's More (Swap for another, Trash, Pin), opening the panel first if it's closed. */
function inMore(title: string, name: RegExp) {
  const more = moreOf(title);
  if (more.getAttribute("aria-expanded") !== "true") fireEvent.click(more);
  return within(rowOf(title)).getByRole("button", { name });
}

describe("PlaylistResults when Tune it settings leave no songs", () => {
  it("offers one tap to clear them, and keeps focus at the playlist", () => {
    const onRefine = vi.fn();
    render(
      <PlaylistResults
        status={{ kind: "done", playlist: emptyTuned }}
        onChange={() => {}}
        emptyMessage={() => "No listener playlists matched."}
        onRefine={onRefine}
      />,
    );
    expect(screen.getAllByText("No songs fit your settings. Loosen them in Tune it, or clear them all.").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Clear all Tune it settings" }));
    expect(onRefine).toHaveBeenCalledWith("start over");
    expect(document.activeElement?.tagName).toBe("SECTION");
  });

  it("blames the vibe, not the settings, when nothing was found to filter", () => {
    render(
      <PlaylistResults
        status={{ kind: "done", playlist: { ...emptyTuned, sourcePlaylistCount: 0 } }}
        onChange={() => {}}
        emptyMessage={() => "No listener playlists matched."}
        onRefine={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Clear all Tune it settings" })).toBeNull();
    expect(screen.getAllByText("No listener playlists matched.").length).toBeGreaterThan(0);
    // Nothing to refine: new words go in the search, not in Refine it ("didn't understand").
    expect(screen.queryByLabelText("Refine it")).toBeNull();
  });

  it("keeps Refine it when the settings emptied a playlist that had songs, to loosen them there", () => {
    render(
      <PlaylistResults
        status={{ kind: "done", playlist: emptyTuned }}
        onChange={() => {}}
        emptyMessage={() => ""}
        onRefine={() => {}}
      />,
    );
    expect(screen.getByLabelText("Refine it")).toBeTruthy();
  });
});

describe("PlaylistResults after a failed request", () => {
  it("offers Try again when it might work, keeping focus at the playlist", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <PlaylistResults
        status={{ kind: "error", message: "Couldn't reach Viber.", retryable: true }}
        onChange={() => {}}
        emptyMessage={() => ""}
        onRetry={onRetry}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    rerender(
      <PlaylistResults status={{ kind: "loading", label: "Loading…" }} onChange={() => {}} emptyMessage={() => ""} onRetry={onRetry} />,
    );
    expect(document.activeElement?.tagName).toBe("SECTION");
  });

  it("doesn't offer it for a mistake trying again won't fix", () => {
    render(
      <PlaylistResults
        status={{ kind: "error", message: "Describe a vibe first." }}
        onChange={() => {}}
        emptyMessage={() => ""}
        onRetry={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("PlaylistResults with songs, while the address is still catching up", () => {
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
    playlistHits: 3,
    fitScore: 0.88,
    fitLabel: "Strong fit" as const,
    reason: "3 different listeners filed this under “gym hype”.",
  };
  const gymHype: VibePlaylist = {
    vibe: "gym hype",
    sourcePlaylistCount: 3,
    basedOn: "3 listener playlists",
    tracks: [song],
    reserve: [],
    tuned: true,
    feeling: "sad",
  };

  it("remembers and copies the playlist's own link, not the old address", async () => {
    const storage = installMemoryStorage();
    // The router hasn't moved the address to the new search yet.
    window.history.replaceState(null, "", "/vibe?v=late%20night%20drive&feel=sad");
    let copied = "";
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => void (copied = text) },
      configurable: true,
    });
    render(
      <PlaylistResults
        status={{ kind: "done", playlist: gymHype, link: "/vibe?v=gym%20hype&feel=sad" }}
        onChange={() => {}}
        emptyMessage={() => ""}
      />,
    );
    const recent = JSON.parse(storage.getItem("voober.recent") ?? "[]");
    expect(recent[0]).toMatchObject({ href: "/vibe?v=gym%20hype&feel=sad", title: "gym hype · Sad" });
    fireEvent.click(screen.getByRole("button", { name: /Share & export/ }));
    fireEvent.click(screen.getByRole("button", { name: /Copy link/ }));
    // Said inside the Share & export panel, by the button, not under the songs far below.
    const said = await screen.findByText(/Link copied/);
    expect(screen.getByRole("group", { name: "Share and export" }).contains(said)).toBe(true);
    expect(copied).toBe(`${window.location.origin}/vibe?v=gym%20hype&feel=sad`);
    expect(track).toHaveBeenCalledWith("share");
    expect(screen.getByText("Feel: Sad")).toBeTruthy();
  });

  it("sends the playlist's own link to the share sheet, copying it instead if that fails", async () => {
    window.history.replaceState(null, "", "/vibe?v=late%20night%20drive");
    let copied = "";
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => void (copied = text) },
      configurable: true,
    });
    const share = vi.fn(() => Promise.reject(new DOMException("Not allowed", "NotAllowedError")));
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    render(
      <PlaylistResults
        status={{ kind: "done", playlist: gymHype, link: "/vibe?v=gym%20hype&feel=sad" }}
        onChange={() => {}}
        emptyMessage={() => ""}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Share & export/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send to…" }));

    expect(share).toHaveBeenCalledWith({
      title: "gym hype · Sad",
      text: "1 song for “gym hype”, picked by Viber",
      url: `${window.location.origin}/vibe?v=gym%20hype&feel=sad`,
    });
    expect(await screen.findByText(/Link copied/)).toBeTruthy();
    expect(copied).toBe(`${window.location.origin}/vibe?v=gym%20hype&feel=sad`);
    delete (navigator as Partial<Navigator>).share;
  });

  it("asks for a picture of the playlist with its title, Feel and fits, and no covers", async () => {
    const asked: { url: string; body?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        asked.push({ url, body: init?.body as string | undefined });
        return url === "/api/card" ? new Response("{}", { status: 500 }) : Response.json({ energies: {} });
      }),
    );
    render(
      <PlaylistResults
        status={{ kind: "done", playlist: gymHype, link: "/vibe?v=gym%20hype&feel=sad" }}
        onChange={() => {}}
        emptyMessage={() => ""}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Share & export/ }));
    fireEvent.click(screen.getByRole("button", { name: "Share as image" }));

    expect(await screen.findByText("Couldn't make the image. Try again.")).toBeTruthy();
    const card = JSON.parse(asked.find(({ url }) => url === "/api/card")!.body!);
    expect(card).toEqual({
      title: "Gym Hype",
      songCount: 1,
      lengthSeconds: song.durationSeconds,
      feeling: "sad",
      songs: [{ title: song.title, artist: song.artist, fit: 0.88 }],
    });
    vi.unstubAllGlobals();
  });
});

describe("PlaylistResults when Add more uses up the last songs", () => {
  it("says so and keeps focus at the playlist as the button goes away", () => {
    installMemoryStorage();
    const track = (id: number) => ({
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
      reason: "2 different listeners filed this under “road trip”.",
    });
    let playlist: VibePlaylist = {
      vibe: "road trip",
      sourcePlaylistCount: 3,
      basedOn: "3 listener playlists",
      tracks: [track(1)],
      reserve: [track(2), track(3)],
      tuned: false,
    };
    const { rerender } = render(
      <PlaylistResults status={{ kind: "done", playlist }} onChange={(next) => (playlist = next)} emptyMessage={() => ""} />,
    );
    const button = screen.getByRole("button", { name: "＋ Add 2 more songs" });
    button.focus();
    fireEvent.click(button);
    rerender(<PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />);
    expect(playlist.tracks).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Add .* more songs/ })).toBeNull();
    expect(screen.getByText(/That's every song Viber found for this one/)).toBeTruthy();
    expect(document.activeElement?.tagName).toBe("SECTION");

    // With one song left over, it's "1 more song", not "1 more songs".
    playlist = { ...playlist, tracks: [track(1)], reserve: [track(2)] };
    rerender(
      <PlaylistResults status={{ kind: "done", playlist }} onChange={(next) => (playlist = next)} emptyMessage={() => ""} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "＋ Add 1 more song" }));
    expect(screen.getByText(/Added 1 more song\. That's every song/)).toBeTruthy();
  });
});

describe("PlaylistResults keyboard focus after Trash, Swap for another and Undo", () => {
  const track = (id: number) => ({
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
    reason: "2 different listeners filed this under “road trip”.",
  });

  /** The results, keeping the playlist changes Trash, Swap and Undo make, like a page does. */
  function RoadTrip() {
    const [playlist, setPlaylist] = useState<VibePlaylist>({
      vibe: "road trip",
      sourcePlaylistCount: 3,
      basedOn: "3 listener playlists",
      tracks: [track(1), track(2)],
      reserve: [track(3)],
      tuned: false,
    });
    return <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} />;
  }

  afterEach(() => vi.unstubAllGlobals());

  it("moves to More on the song taking the old one's place, with its panel closed, and back after Undo", async () => {
    installMemoryStorage();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    render(<RoadTrip />);

    const trash = inMore("Song 1", /^Trash/);
    await act(async () => fireEvent.click(trash));
    expect(screen.queryByText("Song 1")).toBeNull();
    expect(document.activeElement).toBe(moreOf("Song 3"));
    expect(moreOf("Song 3").getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: /^More for/ })).toBeNull();

    // No songs left to swap in, so Song 3 just goes: focus moves on to the last song's More.
    const swap = inMore("Song 3", /^Swap for another/);
    await act(async () => fireEvent.click(swap));
    expect(screen.queryByText("Song 3")).toBeNull();
    expect(document.activeElement).toBe(moreOf("Song 2"));

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Undo" })));
    expect(document.activeElement).toBe(moreOf("Song 3"));
  });

  it("says what Trash did once, at the bottom with one Undo, marks the new song, and Undo brings the old one back", async () => {
    installMemoryStorage();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    const { container } = render(<RoadTrip />);

    const trash = inMore("Song 2", /^Trash/);
    await act(async () => fireEvent.click(trash));
    const message = "Trashed “Song 2” and added “Song 3”.";
    const live = [...container.querySelectorAll('[aria-live="polite"]')].filter((region) =>
      region.textContent?.includes(message),
    );
    expect(live).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Undo" })).toHaveLength(1);
    expect(rowOf("Song 3").hasAttribute("data-new")).toBe(true);
    expect(rowOf("Song 1").hasAttribute("data-new")).toBe(false);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Undo" })));
    expect(rowOf("Song 2")).toBeTruthy();
    expect(screen.queryByText("Song 3")).toBeNull();
    expect(screen.getByText("Brought back “Song 2”.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });
});

describe("PlaylistResults button names", () => {
  const song = (id: number, title: string) => ({
    id,
    title,
    artist: `Artist ${id}`,
    album: "Album",
    artworkUrl: null,
    previewUrl: `https://cdn.deezer.com/${id}.mp3`,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: 2,
    fitScore: 0.75,
    fitLabel: "Good fit" as const,
    reason: "2 different listeners filed this under “road trip”.",
  });
  const playlist: VibePlaylist = {
    vibe: "road trip",
    sourcePlaylistCount: 3,
    basedOn: "3 listener playlists",
    tracks: [song(1, "Save Your Tears (Remix)"), song(2, "Kids")],
    reserve: [song(3, "Reserve")],
    tuned: false,
  };

  afterEach(() => vi.unstubAllGlobals());

  it("names each row's buttons with the visible word first, then the song", async () => {
    installMemoryStorage();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    render(<PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />);
    const like = screen.getByRole("button", { name: "Like Save Your Tears (Remix)" });
    expect(screen.getByRole("button", { name: "Like Kids" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dislike Kids" })).toBeTruthy();
    // The rest wait under More, still named for the song.
    fireEvent.click(screen.getByRole("button", { name: "More for Kids" }));
    expect(screen.getByRole("button", { name: "Trash Kids" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Swap for another Kids" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pin Kids" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "More like this Kids" })).toBeTruthy();
    // The play button keeps its own wording.
    expect(screen.getByRole("button", { name: "Play preview of Kids" })).toBeTruthy();

    expect(like.getAttribute("aria-pressed")).toBe("false");
    await act(async () => fireEvent.click(like));
    expect(screen.getByRole("button", { name: "Like Save Your Tears (Remix)" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("likes the playing song from the now-playing bar, the same as its row's Like", async () => {
    installMemoryStorage();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined); // jsdom can't play sound.
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
    render(<PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play preview of Kids" })));
    const bar = screen.getByRole("region", { name: "Now playing" });
    expect(bar.textContent).toContain("2 of 2");

    await act(async () => fireEvent.click(within(bar).getByRole("button", { name: "Like Kids" })));

    expect(within(bar).getByRole("button", { name: "Like Kids" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(rowOf("Kids")).getByRole("button", { name: "Like Kids" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/^Liked “Kids”/)).toBeTruthy();
    cleanup(); // Leaving the page pauses the song, which jsdom can't do either.
    vi.restoreAllMocks();
  });

  it("draws icons instead of emoji, so no button or link is named with one", () => {
    installMemoryStorage();
    const { container } = render(
      <PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />,
    );
    const controls = [...screen.getAllByRole("button"), ...screen.getAllByRole("link")];
    expect(controls.length).toBeGreaterThan(10);
    for (const control of controls) expect(control.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    // Every icon is decorative and kept out of the tab order (the energy shape is a picture with
    // a name, tested in EnergyShape.test.tsx).
    const icons = container.querySelectorAll("svg:not([role=img])");
    expect(icons.length).toBeGreaterThan(10);
    for (const icon of icons) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
      expect(icon.getAttribute("focusable")).toBe("false");
    }
  });
});

describe("PlaylistResults Pin and New picks", () => {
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
    reason: "2 different listeners filed this under “road trip”.",
  });

  /** Three songs on screen and four spare, keeping changes the way a page does. */
  function RoadTrip() {
    const [playlist, setPlaylist] = useState<VibePlaylist>({
      vibe: "road trip",
      sourcePlaylistCount: 3,
      basedOn: "3 listener playlists",
      tracks: [song(1), song(2), song(3)],
      reserve: [song(4), song(5), song(6), song(7)],
      tuned: false,
    });
    return <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} />;
  }

  const shownSongs = () =>
    within(screen.getByRole("list"))
      .getAllByRole("listitem")
      .map((row) => row.querySelector("bdi")?.textContent);

  it("keeps pinned songs in their places, swaps the rest, and Undo brings them back", () => {
    installMemoryStorage();
    render(<RoadTrip />);
    const pinOf = (title: string) => inMore(title, /^Pin/);

    // New picks only shows up once something is pinned.
    expect(screen.queryByRole("button", { name: "New picks" })).toBeNull();
    fireEvent.click(pinOf("Song 2"));
    expect(pinOf("Song 2").textContent?.trim()).toBe("Pinned Song 2");
    expect(pinOf("Song 2").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "New picks" }));
    expect(shownSongs()).toEqual(["Song 4", "Song 2", "Song 5"]);
    expect(screen.getByText(/New picks: swapped 2 songs, kept 1 song you pinned\./)).toBeTruthy();
    // Still pinned after the swap.
    expect(pinOf("Song 2").textContent?.trim()).toBe("Pinned Song 2");

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3"]);
    // Undo is gone, so keyboard focus goes back to New picks rather than the top of the page.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "New picks" }));
  });

  it("Refine it “keep the first 2” keeps those, swaps the rest, and doesn't remake the playlist", () => {
    installMemoryStorage();
    const onRefine = vi.fn();
    function Refinable() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "road trip",
        sourcePlaylistCount: 3,
        basedOn: "3 listener playlists",
        tracks: [song(1), song(2), song(3), song(4)],
        reserve: [song(5), song(6), song(7)],
        tuned: false,
      });
      return (
        <PlaylistResults
          status={{ kind: "done", playlist }}
          onChange={setPlaylist}
          emptyMessage={() => ""}
          onRefine={onRefine}
        />
      );
    }
    render(<Refinable />);
    // A pinned song lower down stays too.
    fireEvent.click(inMore("Song 4", /^Pin\b/));

    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "keep the first two, swap the rest" } });
    fireEvent.click(screen.getByRole("button", { name: "Refine" }));

    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 5", "Song 4"]);
    expect(screen.getByText(/Swapped 1 song, kept 3 songs, including 1 you pinned\./)).toBeTruthy();
    expect(onRefine).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3", "Song 4"]);
    expect(document.activeElement).toBe(screen.getByLabelText("Refine it"));

    // New picks reports under Refine it too, by the buttons, not under the last song.
    fireEvent.click(screen.getByRole("button", { name: "New picks" }));
    const refineForm = screen.getByLabelText("Refine it").closest("form")!;
    expect(within(refineForm).getByText(/New picks: swapped 3 songs, kept 1 song you pinned\./)).toBeTruthy();

    // A later Trash takes over Undo: the swap's Undo can't quietly take the Trash back too.
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    fireEvent.click(inMore("Song 4", /^Trash/));
    expect(within(refineForm).queryByRole("button", { name: "Undo" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Undo" })).toHaveLength(1);
    vi.unstubAllGlobals();

    // Other words still go to the page to remake the playlist.
    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "no rap" } });
    fireEvent.click(screen.getByRole("button", { name: "Refine" }));
    expect(onRefine).toHaveBeenCalledWith("no rap");
  });

  it("Refine it “make it build” orders songs calmest first, unmeasured last, with Undo", async () => {
    installMemoryStorage();
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        asked.push(url);
        return Response.json({ energies: { 1: 0.9, 2: 0.1, 4: 0.5 } });
      }),
    );
    const onRefine = vi.fn();
    function Refinable() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "road trip",
        sourcePlaylistCount: 3,
        basedOn: "3 listener playlists",
        tracks: [song(1), song(2), song(3), song(4)],
        reserve: [],
        tuned: false,
      });
      return (
        <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} onRefine={onRefine} />
      );
    }
    render(<Refinable />);

    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "start slow and build" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refine" })));

    // One request: the energy shape's, made when the playlist showed, which "make it build" reuses.
    expect(asked).toEqual(["/api/energy?ids=1,2,3,4"]);
    expect(shownSongs()).toEqual(["Song 2", "Song 4", "Song 1", "Song 3"]);
    expect(
      screen.getByText(/Ordered from calmest to most energetic\. 1 song couldn't be measured and went to the end\./),
    ).toBeTruthy();
    expect(onRefine).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3", "Song 4"]);
    vi.unstubAllGlobals();
  });

  it("draws the energy shape after the songs, and its Build reorders them with Undo and no new request", async () => {
    installMemoryStorage();
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        asked.push(url);
        const energies = { 1: 0.9, 2: 0.1, 3: 0.5, 4: 0.3 };
        return Response.json({ energies, valences: { 1: 0.5, 2: 0.5, 3: 0.5, 4: 0.5 }, tempos: {} });
      }),
    );
    function Shaped() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "road trip",
        sourcePlaylistCount: 3,
        basedOn: "3 listener playlists",
        tracks: [song(1), song(2), song(3), song(4)],
        reserve: [],
        tuned: false,
      });
      return <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} onRefine={() => {}} />;
    }
    render(<Shaped />);
    // The songs are there before the measurements.
    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3", "Song 4"]);
    expect(screen.getByText("Measuring how these songs sound…")).toBeTruthy();
    expect(await screen.findByRole("img", { name: "Winds down from high-energy to calm · 4 of 4 measured" })).toBeTruthy();

    const build = screen.getByRole("button", { name: "Build" });
    await act(async () => fireEvent.click(build));
    expect(shownSongs()).toEqual(["Song 2", "Song 4", "Song 3", "Song 1"]);
    expect(screen.getByRole("img", { name: "Builds from calm to high-energy · 4 of 4 measured" })).toBeTruthy();
    expect(build.getAttribute("aria-pressed")).toBe("true");
    expect(asked).toEqual(["/api/energy?ids=1,2,3,4"]);

    // Undo is in the message at the bottom of the screen, and puts focus back on Build.
    const toast = screen.getByText("Ordered from calmest to most energetic.").closest("div")!;
    fireEvent.click(within(toast).getByRole("button", { name: "Undo" }));
    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3", "Song 4"]);
    expect(build.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(build);
    vi.unstubAllGlobals();
  });

  it("Refine it “160 bpm” keeps songs near that tempo and swaps in ones that are, with Undo", async () => {
    installMemoryStorage();
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        asked.push(url);
        // Songs 1 and 3 keep step (3 at half time); 2 is too slow; spare 5 is off, 6 fits.
        const energies = { 1: 0.5, 2: 0.5, 3: 0.5, 5: 0.5, 6: 0.5 };
        return Response.json({ energies, tempos: { 1: 162, 2: 118, 3: 79, 5: 100, 6: 157 } });
      }),
    );
    const onRefine = vi.fn();
    function Refinable() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "run",
        sourcePlaylistCount: 1,
        basedOn: "1 listener playlist",
        tracks: [song(1), song(2), song(3)],
        reserve: [song(5), song(6)],
        tuned: false,
      });
      return <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} onRefine={onRefine} />;
    }
    render(<Refinable />);

    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "running at 160 bpm" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refine" })));

    // The songs on screen were measured for the energy shape already; only the spares are asked about.
    expect(asked).toEqual(["/api/energy?ids=1,2,3", "/api/energy?ids=5,6"]);
    expect(shownSongs()).toEqual(["Song 1", "Song 6", "Song 3"]);
    expect(screen.getByText(/^Near 160 BPM \(or half or double it\): kept 2 songs, swapped in 1 song\./)).toBeTruthy();
    expect(onRefine).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3"]);
    vi.unstubAllGlobals();
  });

  it("sends the song codes the playlist already has, so the server needn't look them up", async () => {
    installMemoryStorage();
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        asked.push(url);
        return Response.json({ energies: { 1: 0.9, 2: 0.1 }, tempos: {} });
      }),
    );
    const playlist: VibePlaylist = {
      vibe: "road trip",
      sourcePlaylistCount: 1,
      basedOn: "1 listener playlist",
      tracks: [{ ...song(1), isrc: "USABC2600001" }, song(2)],
      reserve: [],
      tuned: false,
    };
    render(<PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} onRefine={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "start slow and build" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refine" })));

    expect(asked).toEqual(["/api/energy?ids=1,2&isrcs=USABC2600001,"]);
    vi.unstubAllGlobals();
  });

  it("measures a playlist of more than 60 songs in turns, so the last ones are ordered too", async () => {
    installMemoryStorage();
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        asked.push(url);
        const ids = new URL(url, "http://x").searchParams.get("ids")!.split(",").map(Number);
        // The higher the id, the calmer the song, so a build puts song 65 first.
        return Response.json({ energies: Object.fromEntries(ids.map((id) => [id, 1 - id / 100])), tempos: {} });
      }),
    );
    const many = Array.from({ length: 65 }, (_, index) => song(index + 1));
    function Refinable() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "long",
        sourcePlaylistCount: 1,
        basedOn: "1 listener playlist",
        tracks: many,
        reserve: [],
        tuned: false,
      });
      return <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} onRefine={() => {}} />;
    }
    render(<Refinable />);
    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "make it build" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refine" })));

    expect(asked).toHaveLength(2);
    expect(shownSongs()[0]).toBe("Song 65");
    expect(screen.getByText("Ordered from calmest to most energetic.")).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("Refine it naming songs that aren't there swaps nothing and says why", () => {
    const onRefine = vi.fn();
    function Refinable() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "run",
        sourcePlaylistCount: 1,
        basedOn: "1 listener playlist",
        tracks: [song(1), song(2), song(3)],
        reserve: [song(5), song(6)],
        tuned: false,
      });
      return <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} onRefine={onRefine} />;
    }
    render(<Refinable />);
    // The announcement area is there before the first note, so screen readers read that note out.
    const live = screen.getByLabelText("Refine it").closest("form")!.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe("");
    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "keep songs 13-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Refine" }));

    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3"]);
    expect(live?.textContent).toBe("This playlist has 3 songs, so no song is at those places. Nothing was swapped.");
    expect(onRefine).not.toHaveBeenCalled();
  });

  describe("a song lookup that's still running", () => {
    /**
     * Answers /api/energy (the energy shape's request, which Refine it shares) only when `answer`
     * is called; everything else (votes) at once.
     */
    function holdEnergy(body: object) {
      const held: (() => void)[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) =>
          url.startsWith("/api/energy")
            ? new Promise<Response>((resolve) => {
                held.push(() => resolve(Response.json(body)));
              })
            : Promise.resolve(new Response("{}", { status: 200 })),
        ),
      );
      return () => held.splice(0).forEach((answer) => answer());
    }
    function Refinable() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "run",
        sourcePlaylistCount: 1,
        basedOn: "1 listener playlist",
        tracks: [song(1), song(2), song(3)],
        reserve: [song(5), song(6)],
        tuned: false,
      });
      return <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} onRefine={() => {}} />;
    }
    async function ask(words: string) {
      fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: words } });
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refine" })));
    }

    it("drops its answer after a Trash, keeping the Trash's message and Undo", async () => {
      installMemoryStorage();
      const answer = holdEnergy({ energies: { 1: 0.9, 2: 0.1, 3: 0.5 }, tempos: {} });
      render(<Refinable />);
      await ask("make it build");
      expect(screen.getByText("Checking how energetic each song is…")).toBeTruthy();

      const trash = inMore("Song 3", /^Trash/);
      await act(async () => {
        fireEvent.click(trash);
      });
      await act(async () => answer());

      expect(screen.queryByText(/songs changed while Viber was checking/)).toBeNull();
      expect(screen.queryByText(/Ordered from/)).toBeNull();
      expect(screen.getAllByRole("button", { name: "Undo" })).toHaveLength(1);
      vi.unstubAllGlobals();
    });

    it("keeps a song pinned while it ran", async () => {
      installMemoryStorage();
      // Only song 1 keeps step with 160; spare 6 does too.
      const answer = holdEnergy({ energies: { 1: 0.5, 2: 0.5, 3: 0.5, 5: 0.5, 6: 0.5 }, tempos: { 1: 160, 6: 161 } });
      render(<Refinable />);
      await ask("160 bpm");

      fireEvent.click(inMore("Song 2", /^Pin\b/));
      await act(async () => answer());

      expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 6"]);
      expect(screen.getByText(/kept 1 song, plus 1 you pinned, swapped in 1 song/)).toBeTruthy();
      vi.unstubAllGlobals();
    });

    it("says so when no tempo could be found, instead of claiming none are near", async () => {
      installMemoryStorage();
      const answer = holdEnergy({ energies: { 1: 0.5 }, tempos: {} });
      render(<Refinable />);
      await ask("for running");
      await act(async () => answer());

      expect(screen.getByText("Couldn't find the tempo of any of these songs, so nothing changed.")).toBeTruthy();
      expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3"]);
      vi.unstubAllGlobals();
    });
  });

  it("keeps the order and says why when the songs can't be checked", async () => {
    installMemoryStorage();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Couldn't check how these songs sound right now." }, { status: 502 })));
    render(
      <PlaylistResults
        status={{
          kind: "done",
          playlist: { vibe: "x", sourcePlaylistCount: 1, basedOn: "1 listener playlist", tracks: [song(1), song(2)], reserve: [], tuned: false },
        }}
        onChange={() => {
          throw new Error("the order shouldn't change");
        }}
        emptyMessage={() => ""}
        onRefine={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("Refine it"), { target: { value: "wind down" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refine" })));

    expect(screen.getByText("Couldn't check how these songs sound right now.")).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("saves under a title-cased name with a phrase for its Feel", () => {
    installMemoryStorage();
    render(
      <PlaylistResults
        status={{
          kind: "done",
          playlist: { vibe: "rainy sunday morning", feeling: "acoustic", sourcePlaylistCount: 1, basedOn: "1 listener playlist", tracks: [song(1)], reserve: [], tuned: false },
        }}
        onChange={() => {}}
        emptyMessage={() => ""}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Save playlist/ }));
    expect(screen.getByText("Saved “Rainy Sunday Morning, Unplugged”. Find it under Saved.")).toBeTruthy();
  });

  it("names a playlist renamed on Saved by its new name when it's saved again", () => {
    installMemoryStorage();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    function Editable() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "road trip",
        sourcePlaylistCount: 1,
        basedOn: "1 listener playlist",
        tracks: [song(1), song(2)],
        reserve: [song(3)],
        tuned: false,
      });
      return <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} />;
    }
    render(<Editable />);
    const library = renderHook(() => useSavedPlaylists());

    fireEvent.click(screen.getByRole("button", { name: /Save playlist/ }));
    act(() => library.result.current.rename(library.result.current.playlists[0].id, "Drive Mix"));
    fireEvent.click(inMore("Song 2", /^Trash/));
    fireEvent.click(screen.getByRole("button", { name: /Update/ }));

    expect(screen.getByText("Updated “Drive Mix” in Saved.")).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("says so instead of doing nothing when every song is pinned", () => {
    installMemoryStorage();
    render(<RoadTrip />);
    for (const title of ["Song 1", "Song 2", "Song 3"]) {
      fireEvent.click(inMore(title, /^Pin\b/));
    }

    fireEvent.click(screen.getByRole("button", { name: "New picks" }));

    expect(shownSongs()).toEqual(["Song 1", "Song 2", "Song 3"]);
    expect(screen.getByText("Every song is pinned. Unpin some to get new picks for them.")).toBeTruthy();
  });
});

describe("PlaylistResults after the last song is trashed", () => {
  it("says the songs were removed, not that nothing matched, and keeps Undo", async () => {
    installMemoryStorage();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    const only = {
      id: 7,
      title: "Song 7",
      artist: "Artist 7",
      album: "Album",
      artworkUrl: null,
      previewUrl: null,
      deezerUrl: "https://www.deezer.com/track/7",
      durationSeconds: 200,
      explicit: false,
      playlistHits: 2,
      fitScore: 0.75,
      fitLabel: "Good fit" as const,
      reason: "2 different listeners filed this under “road trip”.",
    };
    function LastSong() {
      const [playlist, setPlaylist] = useState<VibePlaylist>({
        vibe: "road trip",
        sourcePlaylistCount: 3,
        basedOn: "3 listener playlists",
        tracks: [only],
        reserve: [],
        tuned: true,
      });
      return (
        <PlaylistResults
          status={{ kind: "done", playlist }}
          onChange={setPlaylist}
          emptyMessage={() => "No listener playlists matched “road trip”."}
          onRefine={() => {}}
        />
      );
    }
    render(<LastSong />);
    const trash = inMore("Song 7", /^Trash/);
    await act(async () => fireEvent.click(trash));
    expect(screen.getAllByText(/You've removed every song in this playlist/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/No listener playlists matched/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear all Tune it settings" })).toBeNull();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Undo" })));
    expect(rowOf("Song 7")).toBeTruthy();
    expect(document.activeElement).toBe(moreOf("Song 7"));
  });
});

describe("PlaylistResults Save", () => {
  it("keeps focus on Save as it turns into Saved, and saves (and counts the save) once", () => {
    const storage = installMemoryStorage();
    vi.mocked(track).mockClear();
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
    render(<PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />);
    const save = screen.getByRole("button", { name: "Save playlist" });
    save.focus();
    fireEvent.click(save);
    const saved = screen.getByRole("button", { name: "✓ Saved" });
    expect(document.activeElement).toBe(saved);
    expect(saved.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(saved);
    expect(Object.keys(JSON.parse(storage.getItem("voober.saved") ?? "{}"))).toHaveLength(1);
    expect(vi.mocked(track).mock.calls).toEqual([["save"]]);
  });
});

describe("PlaylistResults bringing a new playlist into view", () => {
  function loadBelowTheFold(reduceMotion: boolean) {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView; // jsdom doesn't lay pages out, so it has none.
    // The results start far down the page, like under the genre grid.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 5000 } as DOMRect);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: reduceMotion && query === "(prefers-reduced-motion: reduce)",
    }));
    render(<PlaylistResults status={{ kind: "loading", label: "Loading…" }} onChange={() => {}} emptyMessage={() => ""} />);
    return scrollIntoView;
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("glides there normally", () => {
    expect(loadBelowTheFold(false)).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
  });

  it("jumps there when the visitor asked for reduced motion", () => {
    expect(loadBelowTheFold(true)).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });
});

describe("PlaylistResults header", () => {
  const song = {
    id: 1,
    title: "Nightcall",
    artist: "Kavinsky",
    album: "OutRun",
    artworkUrl: null,
    previewUrl: "https://cdn.example/nightcall.mp3",
    deezerUrl: "https://www.deezer.com/track/1",
    durationSeconds: 258,
    explicit: false,
    playlistHits: 5,
    fitScore: 0.97,
    fitLabel: "Strong fit" as const,
    reason: "5 different listeners filed this under “late night drive”.",
  };
  const lateNightDrive: VibePlaylist = {
    vibe: "late night drive",
    sourcePlaylistCount: 15,
    basedOn: "15 listener playlists",
    tracks: [song],
    reserve: [],
    tuned: false,
  };

  it("names what the playlist was made from above its title", () => {
    render(
      <PlaylistResults status={{ kind: "done", playlist: lateNightDrive }} onChange={() => {}} emptyMessage={() => ""} madeFrom="vibe" />,
    );
    const title = screen.getByRole("heading", { name: "late night drive" });
    expect(title.previousElementSibling?.textContent).toBe("Playlist · from a vibe");
  });

  it("just says Playlist when the page doesn't say what it's made from", () => {
    render(<PlaylistResults status={{ kind: "done", playlist: lateNightDrive }} onChange={() => {}} emptyMessage={() => ""} />);
    expect(screen.getByRole("heading", { name: "late night drive" }).previousElementSibling?.textContent).toBe("Playlist");
  });

  it("keeps Play all and Save in the header, still marked for the tutorial", () => {
    render(<PlaylistResults status={{ kind: "done", playlist: lateNightDrive }} onChange={() => {}} emptyMessage={() => ""} />);
    const header = screen.getByRole("heading", { name: "late night drive" }).closest<HTMLElement>("section > div")!;
    const playAll = within(header).getByRole("button", { name: "Play all" });
    expect(playAll.getAttribute("data-tour")).toBe("play");
    expect(within(header).getByRole("button", { name: /^Save/ }).getAttribute("data-tour")).toBe("keep");
    // The songs come after the header, not inside it.
    expect(header.contains(screen.getByRole("list"))).toBe(false);
  });
});
