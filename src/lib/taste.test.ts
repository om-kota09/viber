import { describe, expect, it } from "vitest";
import type { RecommendedTrack, VibePlaylist } from "./recommend";
import { hasLikedArtists, likedArtistKeys, tuneToTaste, untuneFromTaste } from "./taste";

function song(id: number, artist = `Artist ${id}`): RecommendedTrack {
  return {
    id,
    title: `Song ${id}`,
    artist,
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

/** 12 songs (ids 1–12) and 6 backups (ids 13–18), each by its own artist unless given. */
function playlistWith(artists: Record<number, string> = {}): VibePlaylist {
  const songs = Array.from({ length: 18 }, (_, index) => song(index + 1, artists[index + 1]));
  return {
    vibe: "rainy sunday",
    sourcePlaylistCount: 15,
    basedOn: "15 listener playlists",
    tracks: songs.slice(0, 12),
    reserve: songs.slice(12),
    tuned: false,
  };
}

const ids = (tracks: RecommendedTrack[]) => tracks.map((track) => track.id);
const likesRadiohead = likedArtistKeys([{ artist: "Radiohead" }]);

describe("tuneToTaste", () => {
  it("moves songs by a liked artist up three places and labels them", () => {
    const tuned = tuneToTaste(playlistWith({ 8: "Radiohead" }), likesRadiohead);

    expect(ids(tuned.tracks)).toEqual([1, 2, 3, 4, 8, 5, 6, 7, 9, 10, 11, 12]);
    expect(tuned.tracks[4].likedArtistLift).toBe(true);
    expect(tuned.tracks[0].likedArtistLift).toBeUndefined();
    expect(tuned.tunedToTaste).toBe(1);
  });

  it("matches artists however their name is capitalised", () => {
    expect(tuneToTaste(playlistWith({ 8: "RADIOHEAD " }), likesRadiohead).tunedToTaste).toBe(1);
  });

  it("swaps in a backup by a liked artist for the lowest-ranked song, which Trash brings back first", () => {
    const tuned = tuneToTaste(playlistWith({ 15: "Radiohead" }), likesRadiohead);

    expect(ids(tuned.tracks)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 15, 9, 10, 11]);
    expect(ids(tuned.reserve)).toEqual([12, 13, 14, 16, 17, 18]);
    expect(tuned.tracks).toHaveLength(12);
  });

  it("swaps in at most three songs", () => {
    const radioheadBackups = { 13: "Radiohead", 14: "Radiohead", 15: "Radiohead", 16: "Radiohead" };
    const tuned = tuneToTaste(playlistWith(radioheadBackups), likesRadiohead);
    expect(tuned.tracks.filter((track) => track.artist === "Radiohead")).toHaveLength(3);
    expect(tuned.tunedToTaste).toBe(3);
  });

  it("leaves a playlist alone when none of its artists are liked, or nothing would move", () => {
    const plain = playlistWith();
    expect(tuneToTaste(plain, likesRadiohead)).toBe(plain);
    expect(hasLikedArtists(plain, likesRadiohead)).toBe(false);

    // Already at the top, with no backups by them: nothing moves, so nothing is claimed.
    const onTop = playlistWith({ 1: "Radiohead" });
    expect(tuneToTaste(onTop, likesRadiohead)).toBe(onTop);
  });

  it("never changes a song's fit score", () => {
    const tuned = tuneToTaste(playlistWith({ 8: "Radiohead", 15: "Radiohead" }), likesRadiohead);
    expect(tuned.tracks.every((track) => track.fitScore === 0.5)).toBe(true);
  });
});

describe("untuneFromTaste", () => {
  it("puts the original order back exactly", () => {
    const original = playlistWith({ 8: "Radiohead", 15: "Radiohead" });

    const back = untuneFromTaste(tuneToTaste(original, likesRadiohead));

    expect(ids(back.tracks)).toEqual(ids(original.tracks));
    expect(ids(back.reserve)).toEqual(ids(original.reserve));
    expect(back.tunedToTaste).toBeUndefined();
    expect(back.tracks.some((track) => track.likedArtistLift || track.tasteRank !== undefined)).toBe(false);
  });

  it("keeps the playlist's length and leaves out a song trashed since", () => {
    const tuned = tuneToTaste(playlistWith({ 8: "Radiohead" }), likesRadiohead);
    // Trash song 2: the first backup takes its place.
    const [replacement, ...rest] = tuned.reserve;
    const trashed = { ...tuned, tracks: tuned.tracks.map((track) => (track.id === 2 ? replacement : track)), reserve: rest };

    const back = untuneFromTaste(trashed);

    expect(back.tracks).toHaveLength(12);
    expect(ids(back.tracks)).not.toContain(2);
    expect(ids(back.tracks)).toEqual([1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
});
