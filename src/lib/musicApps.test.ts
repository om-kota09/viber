import { describe, expect, it } from "vitest";
import { importList, musicAppLinks, searchableTitle } from "./musicApps";

describe("searchableTitle", () => {
  it("drops version tags that make searches miss", () => {
    expect(searchableTitle("Here Comes The Sun (Remastered 2009)")).toBe("Here Comes The Sun");
    expect(searchableTitle("Song 2 (2012 Remaster)")).toBe("Song 2");
    expect(searchableTitle("Formula (From \"Euphoria\" An HBO Original Series)")).toBe("Formula");
    expect(searchableTitle("Blackbird - 2018 Remaster")).toBe("Blackbird");
  });

  it("keeps parts that are really the title, like a featured artist", () => {
    expect(searchableTitle("Best Friend (feat. Doja Cat)")).toBe("Best Friend (feat. Doja Cat)");
    expect(searchableTitle("(Sittin' On) the Dock of the Bay")).toBe("(Sittin' On) the Dock of the Bay");
    expect(searchableTitle("Stayin' (Alive)")).toBe("Stayin' (Alive)");
    expect(searchableTitle("Mr. Brightside (Live)")).toBe("Mr. Brightside");
  });
});

describe("musicAppLinks", () => {
  it("searches each app for the song and artist", () => {
    const links = musicAppLinks("Nightcall", "Kavinsky");
    expect(links.map((link) => link.app)).toEqual(["Spotify", "Apple Music", "YouTube Music"]);
    expect(links[0].url).toBe("https://open.spotify.com/search/Nightcall%20Kavinsky");
    expect(links[1].url).toBe("https://music.apple.com/us/search?term=Nightcall%20Kavinsky");
    expect(links[2].url).toBe("https://music.youtube.com/search?q=Nightcall%20Kavinsky");
  });

  it("makes safe links from titles with symbols", () => {
    expect(musicAppLinks("WAP & Co / 100%", "Cardi B")[0].url).toBe(
      "https://open.spotify.com/search/WAP%20%26%20Co%20%2F%20100%25%20Cardi%20B",
    );
  });
});

describe("importList", () => {
  it("writes one “Artist - Title” line per song, with nothing TuneMyMusic would count as a song", () => {
    const text = importList([
      { title: "No Surprises", artist: "Radiohead" },
      { title: "Dreams (2004 Remaster)", artist: "Fleetwood Mac" },
    ]);
    // Pasted with a name line and numbers, TuneMyMusic counted 13 songs for 12 (2026-12-06).
    expect(text.split("\n")).toEqual(["Radiohead - No Surprises", "Fleetwood Mac - Dreams"]);
  });
});
