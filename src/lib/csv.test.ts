import { describe, expect, it } from "vitest";
import { csvFileName, playlistCsv } from "./csv";

describe("playlistCsv", () => {
  it("writes a header and one row per song, in order", () => {
    expect(
      playlistCsv([
        { title: "No Surprises", artist: "Radiohead", album: "OK Computer" },
        { title: "Dreams", artist: "Fleetwood Mac", album: "Rumours" },
      ]),
    ).toBe("﻿Title,Artist,Album\r\nNo Surprises,Radiohead,OK Computer\r\nDreams,Fleetwood Mac,Rumours\r\n");
  });

  it("quotes commas, quotes and line breaks so each song stays one row of three cells", () => {
    const csv = playlistCsv([{ title: 'Say "Hi", Then\nGo', artist: "Crosby, Stills & Nash", album: "CSN" }]);
    expect(csv.split("\r\n")[1]).toBe('"Say ""Hi"", Then\nGo","Crosby, Stills & Nash",CSN');
  });

  it("keeps accents and other scripts as they are", () => {
    expect(playlistCsv([{ title: "夜に駆ける", artist: "YOASOBI", album: "Beyoncé" }])).toContain("夜に駆ける,YOASOBI,Beyoncé");
  });

  it("stops a spreadsheet from running a title as a formula", () => {
    const row = playlistCsv([{ title: "=HYPERLINK(\"x\")", artist: "-M-", album: "@home" }]).split("\r\n")[1];
    expect(row).toBe('"\'=HYPERLINK(""x"")",\'-M-,\'@home');
  });

  it("leaves the album blank when a saved song has none", () => {
    expect(playlistCsv([{ title: "Dreams", artist: "Fleetwood Mac" }]).split("\r\n")[1]).toBe("Dreams,Fleetwood Mac,");
  });
});

describe("csvFileName", () => {
  it("names the file after the playlist", () => {
    expect(csvFileName("Late night drive!")).toBe("late-night-drive-viber.csv");
    expect(csvFileName("rainy sunday · Calm")).toBe("rainy-sunday-calm-viber.csv");
    expect(csvFileName("Café Beyoncé")).toBe("cafe-beyonce-viber.csv");
  });

  it("falls back to a plain name when the title has nothing usable", () => {
    expect(csvFileName("  ?!  ")).toBe("viber-playlist.csv");
  });
});
