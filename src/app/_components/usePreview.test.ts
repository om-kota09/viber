import { describe, expect, it } from "vitest";
import { nextPlayable } from "./usePreview";

const songs = [
  { id: 1, previewUrl: "a.mp3" },
  { id: 2, previewUrl: null },
  { id: 3, previewUrl: "c.mp3" },
];

describe("nextPlayable", () => {
  it("starts with the first song that has a preview", () => {
    expect(nextPlayable(songs, null)?.id).toBe(1);
    expect(nextPlayable(songs.slice(1), null)?.id).toBe(3);
  });

  it("skips songs without a preview and stops at the end", () => {
    expect(nextPlayable(songs, 1)?.id).toBe(3);
    expect(nextPlayable(songs, 3)).toBeNull();
  });

  it("starts again from the top when the playing song left the list", () => {
    expect(nextPlayable(songs, 99)?.id).toBe(1);
  });
});
