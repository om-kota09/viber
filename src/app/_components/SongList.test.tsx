// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SongList from "./SongList";

const debaser = {
  id: 1,
  title: "Debaser",
  artist: "Pixies",
  album: "Doolittle",
  artworkUrl: null,
  previewUrl: "https://cdnt-preview.dzcdn.net/debaser.mp3",
  deezerUrl: "https://www.deezer.com/track/1",
  durationSeconds: 172,
  explicit: false,
};

beforeEach(() => {
  // jsdom can't play sound, so playing says it has started at once.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
    this.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("SongList's now-playing bar", () => {
  it("puts keyboard focus back on the song's play button when Stop makes the bar go away", async () => {
    render(<SongList songs={[debaser]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play preview of Debaser" })));
    const bar = screen.getByRole("region", { name: "Now playing" });
    expect(bar.textContent).toContain("Debaser");

    const stop = screen.getByRole("button", { name: "Stop" });
    stop.focus();
    await act(async () => fireEvent.click(stop));
    expect(screen.queryByRole("region", { name: "Now playing" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Play preview of Debaser" }));
  });

  it("pauses and resumes the same song from the bar or its own button, keeping the bar", async () => {
    render(<SongList songs={[debaser]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play preview of Debaser" })));

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Pause" })));

    expect(screen.getByRole("region", { name: "Now playing" }).textContent).toContain("paused");
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    // The song's own button now offers to play it again, from where it stopped.
    const own = screen.getByRole("button", { name: "Play preview of Debaser" });
    await act(async () => fireEvent.click(own));

    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Now playing" }).textContent).toContain("30-second preview");
  });

  it("goes back a song with Previous during Play all", async () => {
    const hey = { ...debaser, id: 2, title: "Hey", previewUrl: "https://cdnt-preview.dzcdn.net/hey.mp3" };
    render(<SongList songs={[debaser, hey]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play all" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next song" })));
    expect(screen.getByRole("region", { name: "Now playing" }).textContent).toContain("Hey");

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Previous song" })));

    expect(screen.getByRole("region", { name: "Now playing" }).textContent).toContain("Debaser");
  });

  it("stops the song when a search hides it, rather than playing on with nothing to pause it", async () => {
    const other = { ...debaser, id: 2, title: "Gigantic" };
    const { rerender } = render(<SongList songs={[debaser, other]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play preview of Debaser" })));
    expect(screen.getByRole("region", { name: "Now playing" })).toBeTruthy();
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear();

    await act(async () => rerender(<SongList songs={[other]} />));

    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    expect(screen.queryByRole("region", { name: "Now playing" })).toBeNull();
    expect(screen.getByRole("button", { name: "Play preview of Gigantic" })).toBeTruthy();
  });

  it("has no heart in the bar (Liked songs and saved playlists have their own Unlike)", async () => {
    render(<SongList songs={[debaser]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play preview of Debaser" })));

    const bar = screen.getByRole("region", { name: "Now playing" });
    expect(bar.textContent).toContain("1 of 1");
    expect(screen.queryByRole("button", { name: "Like Debaser" })).toBeNull();
  });

  it("takes you to the playing song's play button from its name in the bar", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView; // jsdom doesn't lay pages out, so it has none.
    const other = { ...debaser, id: 2, title: "Gigantic" };
    render(<SongList songs={[other, debaser]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play preview of Debaser" })));

    fireEvent.click(screen.getByRole("button", { name: /^Debaser Pixies/ }));

    const own = screen.getByRole("button", { name: "Pause preview of Debaser" });
    expect(document.activeElement).toBe(own);
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }));
  });
});
