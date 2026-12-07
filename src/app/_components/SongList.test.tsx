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
  // jsdom can't play sound.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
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
});
