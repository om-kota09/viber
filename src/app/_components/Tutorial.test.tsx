// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VibePlaylist } from "@/lib/recommend";
import { installMemoryStorage } from "@/test/memoryStorage";

const navigation = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

/**
 * Tutorial.tsx remembers for the whole tab that the tour has shown, so each test loads a fresh
 * copy of it (and of PlaylistResults, which shows its offer), as a new visit would.
 */
async function freshModules() {
  vi.resetModules();
  const { default: Tutorial } = await import("./Tutorial");
  const { default: PlaylistResults } = await import("./PlaylistResults");
  const { track } = await import("./analytics");
  return { Tutorial, PlaylistResults, track: vi.mocked(track) };
}

/** The home page's start area: the vibe box, a Try link and Surprise me. */
function HomeStart({ onSubmit = () => {} }: { onSubmit?: () => void }) {
  return (
    <div data-tour="start">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <label htmlFor="home-vibe">What&apos;s the vibe?</label>
        <input id="home-vibe" name="v" required />
        <button type="submit">Make playlist</button>
      </form>
      <a href="/vibe?v=gym%20hype">gym hype</a>
      <button type="button">Surprise me</button>
    </div>
  );
}

const playlist: VibePlaylist = {
  vibe: "late night drive",
  sourcePlaylistCount: 3,
  basedOn: "3 listener playlists",
  tracks: [
    {
      id: 1,
      title: "Nightcall",
      artist: "Kavinsky",
      album: "OutRun",
      artworkUrl: null,
      previewUrl: "https://cdns-preview.dzcdn.net/stream/nightcall.mp3",
      deezerUrl: "https://www.deezer.com/track/1",
      durationSeconds: 258,
      explicit: false,
      playlistHits: 3,
      fitScore: 0.88,
      fitLabel: "Strong fit",
      reason: "3 different listeners filed this under “late night drive”.",
    },
  ],
  reserve: [],
  tuned: true,
};

/** Makes reading localStorage throw, as Chrome and Edge do with site data blocked. */
function blockStorage() {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    },
  });
}

/** The rest of a playlist page the tour points at: the menu and Tune it. */
function PageAround() {
  return (
    <>
      <nav aria-label="Main" data-tour="nav">
        <a href="/explore">Explore</a>
      </nav>
      <details>
        <summary data-tour="tune">Tune it</summary>
      </details>
    </>
  );
}

/** The tour's offer above a shared playlist ("1-minute" is in its own span, kept on one line). */
const offer = () => screen.queryByText(/^New to Viber\?/);

beforeEach(() => {
  navigation.pathname = "/";
  window.history.replaceState(null, "", "/");
  installMemoryStorage(); // A first visit: the tutorial starts by itself.
  Element.prototype.scrollIntoView = () => {}; // jsdom doesn't lay pages out, so it has none.
  // Nor sizes: give everything a box, so the tutorial finds what it lights up on screen.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    top: 100,
    left: 100,
    width: 120,
    height: 40,
    bottom: 140,
    right: 220,
    x: 100,
    y: 100,
    toJSON: () => ({}),
  });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Tutorial on the home page", () => {
  it.each(["Skip tutorial", "Escape"])("puts focus in the vibe box when closed with %s", async (how) => {
    const { Tutorial } = await freshModules();
    render(
      <>
        <HomeStart />
        <Tutorial />
      </>,
    );
    const card = await screen.findByRole("dialog");
    expect(document.activeElement).toBe(card);

    await act(async () => {
      if (how === "Escape") fireEvent.keyDown(document, { key: "Escape" });
      else fireEvent.click(screen.getByRole("button", { name: "Skip tutorial" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText("What's the vibe?"));
    expect(localStorage.getItem("voober.tutorial")).toBe("done");
  });

  it("lets the visitor type a vibe without moving on, and moves on when they send it", async () => {
    const { Tutorial } = await freshModules();
    const made = vi.fn();
    render(
      <>
        <HomeStart onSubmit={made} />
        <Tutorial />
      </>,
    );
    expect((await screen.findByRole("dialog")).textContent).toContain("Type how you want to feel");
    const box = screen.getByLabelText("What's the vibe?");

    fireEvent.click(box);
    fireEvent.keyDown(box, { key: "g" });
    fireEvent.change(box, { target: { value: "gym hype" } });
    expect(screen.getByRole("heading", { name: "Make your first playlist" })).toBeTruthy();

    await act(async () => {
      fireEvent.submit(box.closest("form")!);
    });
    expect(made).toHaveBeenCalledTimes(1);
    // On to the playlist steps, waiting for the playlist to show up.
    expect(screen.queryByRole("heading", { name: "Make your first playlist" })).toBeNull();
    expect(screen.getByText("Step 2 of 7")).toBeTruthy();
  });

  it.each(["gym hype", "Surprise me"])("moves on when %s is tapped", async (name) => {
    const { Tutorial } = await freshModules();
    render(
      <>
        <HomeStart />
        <Tutorial />
      </>,
    );
    await screen.findByRole("heading", { name: "Make your first playlist" });
    await act(async () => {
      fireEvent.click(screen.getByText(name));
    });
    expect(screen.getByText("Step 2 of 7")).toBeTruthy();
  });

  it("keeps Tab inside the start area and the card", async () => {
    const { Tutorial } = await freshModules();
    render(
      <>
        <HomeStart />
        <Tutorial />
      </>,
    );
    await screen.findByRole("dialog");
    const order = [
      screen.getByLabelText("What's the vibe?"),
      screen.getByRole("button", { name: "Make playlist" }),
      screen.getByRole("link", { name: "gym hype" }),
      screen.getByRole("button", { name: "Surprise me" }),
      screen.getByRole("button", { name: "Skip tutorial" }),
    ];
    for (const expected of [...order, order[0]]) {
      fireEvent.keyDown(document, { key: "Tab" });
      expect(document.activeElement).toBe(expected);
    }
  });

  it("still starts and closes when reading localStorage throws (Chrome and Edge with site data blocked)", async () => {
    const { Tutorial } = await freshModules();
    // Seen in Edge: the home page and shared playlist links showed "This page couldn't load".
    blockStorage();
    render(
      <>
        <HomeStart />
        <Tutorial />
      </>,
    );
    expect(await screen.findByRole("dialog")).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Tutorial on a shared playlist link", () => {
  beforeEach(() => {
    navigation.pathname = "/vibe";
    window.history.replaceState(null, "", "/vibe?v=late%20night%20drive");
  });

  it("offers the tour instead of dimming the songs, and Start runs it to Done without saving anything", async () => {
    const { Tutorial, PlaylistResults, track } = await freshModules();
    render(
      <>
        <PageAround />
        <PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />
        <Tutorial />
      </>,
    );
    expect((await screen.findByText(/^New to Viber\?/)).textContent?.trim()).toBe("New to Viber? Take the 1-minute tour.");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem("voober.tutorial")).toBe("done");

    const press = async (name: string) => {
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
      });
    };
    await press("Start");
    expect(offer()).toBeNull();
    expect(screen.getByRole("heading", { name: "The fit score" })).toBeTruthy();
    expect(screen.getByText("Step 1 of 6")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("dialog"));

    await press("Next");
    // Listen waits for Play all, which starts the music right then.
    expect(screen.getByRole("heading", { name: "Listen" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    await press("Play all");
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Teach it your taste" })).toBeTruthy();
    await press("Next");
    await press("Next");
    // Keep it only points at Save: it has a Next button, and pressing it saves nothing.
    expect(screen.getByRole("heading", { name: "Keep it or share it" })).toBeTruthy();
    await press("Next");
    expect(screen.getByRole("heading", { name: "You're all set" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Skip tutorial" })).toBeNull();
    await press("Done");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(track.mock.calls.filter(([kind]) => kind === "save")).toEqual([]);
    expect(screen.getByRole("button", { name: /^Save/ }).getAttribute("aria-disabled")).toBeNull();
    // The music played on through the tour, and focus lands on its button.
    expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled();
    expect(document.activeElement?.getAttribute("data-tour")).toBe("play");
    expect(document.activeElement?.textContent?.trim()).toBe("Stop");
  });

  it("closes the offer for this visit even when storage is blocked, putting focus on Play all", async () => {
    const { Tutorial, PlaylistResults } = await freshModules();
    blockStorage();
    const page = (
      <>
        <PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />
        <Tutorial />
      </>
    );
    const { unmount } = render(page);
    const close = await screen.findByRole("button", { name: "Close" });
    await act(async () => {
      fireEvent.click(close);
    });
    expect(offer()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Play all" }));

    // Another shared playlist on the same visit doesn't offer it again.
    unmount();
    render(page);
    await screen.findByRole("button", { name: "Play all" });
    expect(offer()).toBeNull();
  });

  it("doesn't start the tour on the home page after the offer was closed, even with storage blocked", async () => {
    const { Tutorial, PlaylistResults } = await freshModules();
    blockStorage();
    const { rerender } = render(
      <>
        <PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />
        <Tutorial />
      </>,
    );
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Close" }));
    });

    navigation.pathname = "/";
    window.history.replaceState(null, "", "/");
    rerender(
      <>
        <HomeStart />
        <Tutorial />
      </>,
    );
    await screen.findByLabelText("What's the vibe?");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers Next on Listen when no song has a preview, so Play all can't be pressed", async () => {
    const { Tutorial, PlaylistResults } = await freshModules();
    const silent = { ...playlist, tracks: playlist.tracks.map((track) => ({ ...track, previewUrl: null })) };
    render(
      <>
        <PageAround />
        <PlaylistResults status={{ kind: "done", playlist: silent }} onChange={() => {}} emptyMessage={() => ""} />
        <Tutorial />
      </>,
    );
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Start" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    });
    expect(screen.getByRole("heading", { name: "Listen" })).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    });
    expect(screen.getByRole("heading", { name: "Teach it your taste" })).toBeTruthy();
  });

  it("brings Play all into view as the tour closes, where its focus can be seen", async () => {
    const { Tutorial, PlaylistResults } = await freshModules();
    const scrolledTo: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolledTo.push(this);
    };
    render(
      <>
        <PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />
        <Tutorial />
      </>,
    );
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Start" }));
    });
    scrolledTo.length = 0;
    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
    });
    const playAll = screen.getByRole("button", { name: "Play all" });
    expect(document.activeElement).toBe(playAll);
    expect(scrolledTo.at(-1)).toBe(playAll);
  });

  it("isn't offered to someone who has seen the tutorial", async () => {
    const { Tutorial, PlaylistResults } = await freshModules();
    localStorage.setItem("voober.tutorial", "done");
    render(
      <>
        <PlaylistResults status={{ kind: "done", playlist }} onChange={() => {}} emptyMessage={() => ""} />
        <Tutorial />
      </>,
    );
    await screen.findByRole("button", { name: "Play all" });
    expect(offer()).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
