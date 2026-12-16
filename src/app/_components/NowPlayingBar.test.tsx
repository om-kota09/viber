// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import NowPlayingBar from "./NowPlayingBar";

const songs = [
  { id: 1, title: "Debaser", artist: "Pixies", artworkUrl: "https://cdn-images.dzcdn.net/images/cover/a/250x250-000000-80-0-0.jpg" },
  { id: 2, title: "Hey", artist: "Pixies", artworkUrl: null },
];

function props(overrides: Partial<ComponentProps<typeof NowPlayingBar>> = {}): ComponentProps<typeof NowPlayingBar> {
  return {
    song: songs[0],
    position: 1,
    total: 12,
    audio: null,
    playingAll: true,
    paused: false,
    loading: false,
    playButton: () => null,
    onPauseResume: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onSeek: vi.fn(),
    onStop: vi.fn(),
    ...overrides,
  };
}

const liveRegion = () => document.querySelector("[aria-live='polite']");

afterEach(cleanup);

describe("NowPlayingBar", () => {
  it("shows the song's cover, its place in the list and the time", () => {
    render(<NowPlayingBar {...props({ position: 3 })} />);

    const bar = screen.getByRole("region", { name: "Now playing" });
    expect(bar.querySelector("img")?.getAttribute("src")).toContain("250x250");
    expect(bar.textContent).toContain("0:00 / –:–– · 3 of 12");
  });

  it("likes the song with the heart, which shows whether it's liked", () => {
    const onToggleLike = vi.fn();
    const { rerender } = render(<NowPlayingBar {...props({ onToggleLike })} />);
    const heart = screen.getByRole("button", { name: "Like Debaser" });
    expect(heart.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(heart);
    expect(onToggleLike).toHaveBeenCalledOnce();

    rerender(<NowPlayingBar {...props({ onToggleLike, liked: true })} />);
    expect(screen.getByRole("button", { name: "Like Debaser" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("shows Loading… and a spinner while the song loads, keeping the Pause button's name", () => {
    render(<NowPlayingBar {...props({ loading: true })} />);

    const pause = screen.getByRole("button", { name: "Pause" });
    expect(pause.getAttribute("aria-busy")).toBe("true");
    expect(pause.querySelector("svg")).toBeNull();
    expect(screen.getByRole("region", { name: "Now playing" }).textContent).toContain("Loading…");
  });

  it("tells screen readers about a new song in Play all, but not about pausing or resuming", () => {
    const { rerender } = render(<NowPlayingBar {...props()} />);
    expect(liveRegion()?.textContent).toBe("");

    rerender(<NowPlayingBar {...props({ song: songs[1], position: 2 })} />);
    expect(liveRegion()?.textContent).toBe("Now playing: Hey by Pixies");

    rerender(<NowPlayingBar {...props({ song: songs[1], position: 2, paused: true })} />);
    rerender(<NowPlayingBar {...props({ song: songs[1], position: 2, paused: false })} />);
    expect(liveRegion()?.textContent).toBe("Now playing: Hey by Pixies");
  });

  it("says nothing when one song is played by itself", () => {
    const { rerender } = render(<NowPlayingBar {...props({ song: null, playingAll: false })} />);

    rerender(<NowPlayingBar {...props({ playingAll: false })} />);

    expect(liveRegion()?.textContent).toBe("");
  });

  it("takes you to the song in the list from its name, without smooth scrolling under reduced motion", () => {
    const playButton = document.createElement("button");
    document.body.append(playButton);
    playButton.scrollIntoView = vi.fn();
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(prefers-reduced-motion: reduce)" }));
    render(<NowPlayingBar {...props({ playButton: () => playButton })} />);

    fireEvent.click(screen.getByRole("button", { name: /^Debaser/ }));

    expect(playButton.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "center" });
    expect(document.activeElement).toBe(playButton);
    playButton.remove();
    vi.unstubAllGlobals();
  });
});
