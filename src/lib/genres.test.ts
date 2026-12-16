import { describe, expect, it } from "vitest";
import type { DeezerFetch } from "./deezer";
import { buildGenrePlaylist, genreSearchTerm, listGenres } from "./genres";
import { NO_TUNING } from "./tune";

function track(id: number, title: string, artist: string) {
  return {
    id,
    title,
    duration: 200,
    rank: 1000,
    link: `https://www.deezer.com/track/${id}`,
    artist: { id: id * 10, name: artist },
    album: { title: "" },
  };
}

const folded = track(1, "Folded", "Kehlani");
const goodDays = track(2, "Good Days", "SZA");
const oldie = track(3, "Kiss", "Prince");

function fakeDeezer(chart: unknown = { data: [folded, oldie] }): DeezerFetch {
  return async (path) => {
    if (path === "/genre") {
      return { data: [{ id: 0, name: "All" }, { id: 165, name: "R&B", picture_medium: "rnb.jpg" }] };
    }
    if (path.startsWith("/chart/165/tracks")) return chart;
    if (path.startsWith("/search/playlist")) {
      return { data: [10, 11].map((id) => ({ id, title: "R&B", nb_tracks: 50 })) };
    }
    if (path.startsWith("/playlist/10/")) return { data: [folded, goodDays] };
    if (path.startsWith("/playlist/11/")) return { data: [goodDays, track(4, "Other", "Someone")] };
    return { error: { message: "unknown" } };
  };
}

describe("genres", () => {
  it("lists Deezer's genres without the catch-all one", async () => {
    expect(await listGenres(fakeDeezer())).toEqual([{ id: 165, name: "R&B", artworkUrl: "rnb.jpg" }]);
  });

  it("searches listener playlists the way people name them", () => {
    expect(genreSearchTerm("Rap/Hip Hop")).toBe("hip hop");
    expect(genreSearchTerm("Jazz")).toBe("Jazz");
  });

  it("ranks songs on both the chart and listener playlists first, and says why", async () => {
    const playlist = await buildGenrePlaylist(165, fakeDeezer());

    expect(playlist).not.toBeNull();
    expect(playlist!.vibe).toBe("R&B");
    expect(playlist!.basedOn).toBe("2 listener playlists + the R&B chart");
    const titles = playlist!.tracks.map((t) => t.title);
    expect(titles.slice(0, 2).sort()).toEqual(["Folded", "Good Days"]);
    expect(playlist!.tracks.find((t) => t.title === "Folded")!.reason).toBe(
      "On Deezer's R&B chart; one listener filed it under “R&B”.",
    );
    expect(playlist!.tracks.find((t) => t.title === "Kiss")!.reason).toBe("On Deezer's R&B chart.");
  });

  it("lists the chart as the last source, after the listener playlists, for the evidence grid", async () => {
    const playlist = await buildGenrePlaylist(165, fakeDeezer());

    expect(playlist!.evidenceSources).toEqual([
      { id: 10, title: "R&B", trackCount: 50, weight: "full" },
      { id: 11, title: "R&B", trackCount: 50, weight: "full" },
      { id: 165, title: "Deezer's R&B chart", trackCount: 2, weight: "full", chart: true },
    ]);
    expect(playlist!.evidenceSources).toHaveLength(playlist!.sourcePlaylistCount);
    const bitsOf = (title: string) => playlist!.tracks.find((t) => t.title === title)!.sourceBits;
    expect(bitsOf("Folded")).toBe(0b101);
    expect(bitsOf("Good Days")).toBe(0b011);
    expect(bitsOf("Kiss")).toBe(0b100);
  });

  it("still works from listener playlists when the chart fails", async () => {
    const playlist = await buildGenrePlaylist(165, fakeDeezer({ error: { message: "down" } }));
    expect(playlist!.basedOn).toBe("2 listener playlists");
    expect(playlist!.tracks.map((t) => t.title)[0]).toBe("Good Days");
  });

  it("still works from the chart when every listener playlist fails to load", async () => {
    const deezer = fakeDeezer();
    const failing: DeezerFetch = (path) => (path.startsWith("/playlist/") ? Promise.reject(new Error("timeout")) : deezer(path));
    const playlist = await buildGenrePlaylist(165, failing);
    expect(playlist!.tracks.map((t) => t.title).sort()).toEqual(["Folded", "Kiss"]);
  });

  it("counts the chart as a source, so settings that leave none of its songs are blamed", async () => {
    const noListenerPlaylists: DeezerFetch = async (path) =>
      path.startsWith("/search/playlist") ? { data: [] } : fakeDeezer()(path);
    const playlist = await buildGenrePlaylist(165, noListenerPlaylists, {
      tuning: { ...NO_TUNING, blockedArtists: ["Kehlani", "Prince"] },
    });
    expect(playlist!.tracks).toEqual([]);
    expect(playlist!.tuned).toBe(true);
    expect(playlist!.sourcePlaylistCount).toBe(1);
  });

  it("returns null for a genre Deezer doesn't have", async () => {
    expect(await buildGenrePlaylist(999, fakeDeezer())).toBeNull();
  });
});
