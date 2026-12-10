import { describe, expect, it } from "vitest";
import { newPicks } from "./newPicks";
import type { RecommendedTrack, VibePlaylist } from "./recommend";

function song(id: number): RecommendedTrack {
  return {
    id,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    album: "Album",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: 1,
    fitScore: 0.5,
    fitLabel: "Exploratory pick",
    reason: "Found in a listener playlist",
  };
}

/** `shown` songs (ids 1…shown) and `spare` backups after them. */
function playlist(shown: number, spare: number): VibePlaylist {
  const songs = Array.from({ length: shown + spare }, (_, index) => song(index + 1));
  return {
    vibe: "rainy sunday",
    sourcePlaylistCount: 15,
    basedOn: "15 listener playlists",
    tracks: songs.slice(0, shown),
    reserve: songs.slice(shown),
    tuned: false,
  };
}

const ids = (tracks: RecommendedTrack[]) => tracks.map((track) => track.id);

describe("newPicks", () => {
  it("keeps pinned songs in their places and swaps the rest for the next-best songs", () => {
    const { playlist: next, swappedOut } = newPicks(playlist(5, 10), new Set([2, 4]));

    expect(ids(next.tracks)).toEqual([6, 2, 7, 4, 8]);
    expect(ids(swappedOut)).toEqual([1, 3, 5]);
  });

  it("puts the songs taken out at the end of the reserve, so they can come round again", () => {
    const { playlist: next } = newPicks(playlist(3, 4), new Set([2]));

    expect(ids(next.reserve)).toEqual([6, 7, 1, 3]);
    // Nothing is lost or doubled: the same 7 songs, just moved around.
    expect(ids([...next.tracks, ...next.reserve]).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("swaps every song when none are pinned", () => {
    expect(ids(newPicks(playlist(3, 5), new Set()).playlist.tracks)).toEqual([4, 5, 6]);
  });

  it("swaps the top unpinned songs first when the reserve runs short", () => {
    const { playlist: next, swappedOut } = newPicks(playlist(4, 2), new Set([1]));

    expect(ids(next.tracks)).toEqual([1, 5, 6, 4]);
    expect(ids(swappedOut)).toEqual([2, 3]);
  });

  it("changes nothing when every song is pinned or there are no spare songs", () => {
    const allPinned = playlist(3, 5);
    expect(newPicks(allPinned, new Set([1, 2, 3]))).toEqual({ playlist: allPinned, swappedOut: [] });

    const noSpares = playlist(3, 0);
    expect(newPicks(noSpares, new Set()).playlist).toBe(noSpares);
  });
});
