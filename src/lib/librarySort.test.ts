import { describe, expect, it } from "vitest";
import { isOrder, PLAYLIST_ORDERS, sortPlaylists, sortSongs } from "./librarySort";

const songs = [
  { title: "Dreams", artist: "Fleetwood Mac", likedAt: 3 },
  { title: "creep", artist: "radiohead", likedAt: 1 },
  { title: "Halo", artist: "Beyoncé", likedAt: 2 },
  { title: "No Surprises", artist: "Radiohead", likedAt: 4 },
];
const titles = (list: { title: string }[]) => list.map((song) => song.title);

describe("sortSongs", () => {
  it("puts newest or oldest likes first", () => {
    expect(titles(sortSongs(songs, "newest"))).toEqual(["No Surprises", "Dreams", "Halo", "creep"]);
    expect(titles(sortSongs(songs, "oldest"))).toEqual(["creep", "Halo", "Dreams", "No Surprises"]);
  });

  it("sorts by artist, ignoring capitals, then by song within an artist", () => {
    expect(titles(sortSongs(songs, "artist"))).toEqual(["Halo", "Dreams", "creep", "No Surprises"]);
  });

  it("sorts by song name, ignoring capitals", () => {
    expect(titles(sortSongs(songs, "title"))).toEqual(["creep", "Dreams", "Halo", "No Surprises"]);
  });

  it("doesn't change the list it was given", () => {
    const copy = [...songs];
    sortSongs(songs, "title");
    expect(songs).toEqual(copy);
  });
});

describe("sortPlaylists", () => {
  const playlists = [
    { title: "rainy sunday", songs: [1, 2], updatedAt: 1 },
    { title: "Gym hype", songs: [1, 2, 3], updatedAt: 3 },
    { title: "2am study", songs: [1], updatedAt: 2 },
  ];

  it("sorts newest, by name (numbers first) or by most songs", () => {
    expect(titles(sortPlaylists(playlists, "newest"))).toEqual(["Gym hype", "2am study", "rainy sunday"]);
    expect(titles(sortPlaylists(playlists, "name"))).toEqual(["2am study", "Gym hype", "rainy sunday"]);
    expect(titles(sortPlaylists(playlists, "longest"))).toEqual(["Gym hype", "rainy sunday", "2am study"]);
  });

  it("only accepts orders it knows", () => {
    expect(isOrder(PLAYLIST_ORDERS, "name")).toBe(true);
    expect(isOrder(PLAYLIST_ORDERS, "toString")).toBe(false);
  });
});
