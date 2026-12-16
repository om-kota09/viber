import { describe, expect, it } from "vitest";
import { playlistFileName, playlistImageName } from "./playlistFile";

describe("playlist file names", () => {
  it("names files after the playlist", () => {
    expect(playlistFileName("Late night drive!", "csv")).toBe("late-night-drive-viber.csv");
    expect(playlistImageName("Late night drive · Calm")).toBe("viber-late-night-drive-calm.png");
  });

  it("falls back to a plain name when the title has no letters", () => {
    expect(playlistFileName("!!!", "m3u")).toBe("viber-playlist.m3u");
    expect(playlistImageName("!!!")).toBe("viber-playlist.png");
  });
});
