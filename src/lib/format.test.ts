import { describe, expect, it } from "vitest";
import {
  cleanPlaylistTitle,
  filterSongs,
  formatDuration,
  formatPlaylistLength,
  formatSongList,
  sharedVibe,
  shortPlaylistName,
  songCount,
} from "./format";

describe("formatDuration", () => {
  it("shows a song's length as minutes and seconds", () => {
    expect(formatDuration(187)).toBe("3:07");
    expect(formatDuration(59)).toBe("0:59");
  });
});

describe("songCount", () => {
  it("says song, not songs, for one", () => {
    expect(songCount(1)).toBe("1 song");
    expect(songCount(0)).toBe("0 songs");
    expect(songCount(12)).toBe("12 songs");
  });
});

describe("formatPlaylistLength", () => {
  it("shows playlist lengths in words, with hours once they pass an hour", () => {
    expect(formatPlaylistLength(40 * 60 + 27)).toBe("40 min");
    expect(formatPlaylistLength(221 * 60 + 49)).toBe("3 hr 42 min");
    expect(formatPlaylistLength(2 * 3600 + 10)).toBe("2 hr");
  });
});

describe("formatSongList", () => {
  it("lists each song as a numbered title and artist under the playlist's name", () => {
    const text = formatSongList("Late Night Drive", [
      { title: "Nightcall", artist: "Kavinsky" },
      { title: "Midnight City", artist: "M83" },
    ]);
    expect(text.split("\n")).toEqual([
      "Late Night Drive (made with VooBer)",
      "1. Nightcall – Kavinsky",
      "2. Midnight City – M83",
    ]);
  });
});

describe("cleanPlaylistTitle", () => {
  it("tidies spaces and refuses blank names", () => {
    expect(cleanPlaylistTitle("  Late   night\tdrive ")).toBe("Late night drive");
    expect(cleanPlaylistTitle("   ")).toBeNull();
    expect(cleanPlaylistTitle("")).toBeNull();
  });

  it("caps long names", () => {
    expect(cleanPlaylistTitle("a".repeat(200))).toHaveLength(80);
  });
});

describe("filterSongs", () => {
  const songs = [
    { title: "Blinding Lights", artist: "The Weeknd", album: "After Hours" },
    { title: "Halo", artist: "Beyoncé", album: "I Am... Sasha Fierce" },
    { title: "Nightcall", artist: "Kavinsky", album: "OutRun" },
  ];

  it("matches title, artist or album, ignoring case and accents", () => {
    expect(filterSongs(songs, "BEYONCE").map((s) => s.title)).toEqual(["Halo"]);
    expect(filterSongs(songs, "outrun").map((s) => s.title)).toEqual(["Nightcall"]);
  });

  it("needs every word typed, in any order", () => {
    expect(filterSongs(songs, "weeknd blinding").map((s) => s.title)).toEqual(["Blinding Lights"]);
    expect(filterSongs(songs, "weeknd halo")).toEqual([]);
  });

  it("returns everything for an empty search", () => {
    expect(filterSongs(songs, "   ")).toHaveLength(3);
  });
});

describe("sharedVibe", () => {
  it("tidies the vibe from a shared link", () => {
    expect(sharedVibe("  late   night	drive ")).toBe("late night drive");
    expect(sharedVibe(["rainy day", "ignored"])).toBe("rainy day");
  });

  it("is null when the link has no vibe", () => {
    expect(sharedVibe(undefined)).toBeNull();
    expect(sharedVibe("   ")).toBeNull();
  });

  it("cuts long vibes at a word", () => {
    const vibe = sharedVibe("walking home through the city at three in the morning after a long shift at work");
    expect(vibe).toBe("walking home through the city at three in the morning after…");
  });
});

describe("shortPlaylistName", () => {
  it("keeps short names and tidies spaces", () => {
    expect(shortPlaylistName("  late  night drive 🌙 ")).toBe("late night drive 🌙");
  });

  it("cuts long names at a word, within the limit", () => {
    const name = shortPlaylistName("the ultimate late night drive playlist for summer 2024");
    expect(name).toBe("the ultimate late night drive…");
    expect(name.length).toBeLessThanOrEqual(32);
  });

  it("cuts a long name with no spaces mid-word", () => {
    expect(shortPlaylistName("x".repeat(50), 10)).toBe(`${"x".repeat(9)}…`);
  });
});

describe("cutting long text next to an emoji", () => {
  // An emoji is stored as two halves; cutting between them used to leave half, shown as "�".
  const halfAnEmoji = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/;

  it("never leaves half an emoji in a shortened listener playlist name", () => {
    const name = shortPlaylistName(`${"x".repeat(30)}🌙🌙🌙`);
    expect(name).toBe(`${"x".repeat(30)}…`);
    expect(shortPlaylistName("🌙".repeat(50))).toBe(`${"🌙".repeat(15)}…`);
  });

  it("never leaves half an emoji in a shared link's title", () => {
    const vibe = sharedVibe(`a${"🌙".repeat(50)}`)!;
    expect(vibe).toBe(`a${"🌙".repeat(29)}…`);
    expect(vibe).not.toMatch(halfAnEmoji);
  });

  it("never leaves half an emoji in a saved playlist's name", () => {
    expect(cleanPlaylistTitle(`${"y".repeat(79)}🌙`)).toBe("y".repeat(79));
    expect(cleanPlaylistTitle(`${"y".repeat(78)}🌙`)).toBe(`${"y".repeat(78)}🌙`);
  });
});
