import { describe, expect, it } from "vitest";
import { m3uFileName, playlistM3u } from "./m3u";

describe("playlistM3u", () => {
  it("lists each song with its length, artist and title, then its Deezer page", () => {
    const text = playlistM3u("rainy sunday", [
      { id: 3135556, title: "No Surprises", artist: "Radiohead", durationSeconds: 229 },
      { id: 916424, title: "Dreams", artist: "Fleetwood Mac", durationSeconds: 257.6 },
    ]);

    expect(text).toBe(
      [
        "#EXTM3U",
        "#PLAYLIST:rainy sunday",
        "#EXTINF:229,Radiohead - No Surprises",
        "https://www.deezer.com/track/3135556",
        "#EXTINF:258,Fleetwood Mac - Dreams",
        "https://www.deezer.com/track/916424",
        "",
      ].join("\n"),
    );
  });

  it("keeps accents and commas, and marks an unknown length as -1", () => {
    const text = playlistM3u("Café", [{ id: 1, title: "Halo, Live", artist: "Beyoncé" }]);

    expect(text).toContain("#EXTINF:-1,Beyoncé - Halo, Live\n");
  });

  it("can't be made to add entries through line breaks in a title or name", () => {
    const text = playlistM3u("evil\n#EXTINF:1,x", [
      { id: 7, title: "a\r\nhttps://example.com/x.mp3", artist: "b", durationSeconds: 10 },
    ]);

    expect(text.split("\n")).toEqual([
      "#EXTM3U",
      "#PLAYLIST:evil #EXTINF:1,x",
      "#EXTINF:10,b - a https://example.com/x.mp3",
      "https://www.deezer.com/track/7",
      "",
    ]);
  });

  it("leaves out songs without a real Deezer id, so every link is a Deezer song page", () => {
    const text = playlistM3u("x", [
      { id: -1, title: "Bad", artist: "A" },
      { id: 1.5, title: "Odd", artist: "B" },
      { id: 42, title: "Good", artist: "C" },
    ]);

    expect(text).toBe("#EXTM3U\n#PLAYLIST:x\n#EXTINF:-1,C - Good\nhttps://www.deezer.com/track/42\n");
  });
});

describe("m3uFileName", () => {
  it("is named after the playlist, with the UTF-8 playlist extension", () => {
    expect(m3uFileName("Late night drive!")).toBe("late-night-drive-viber.m3u8");
    expect(m3uFileName("  ?!  ")).toBe("viber-playlist.m3u8");
  });
});
