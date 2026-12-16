// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import type { SavedPlaylist } from "./library";
import SavedPlaylists from "./SavedPlaylists";

function song(id: number, title: string) {
  return {
    id,
    title,
    artist: "Pixies",
    album: "Doolittle",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 180,
    explicit: false,
  };
}

const doolittle: SavedPlaylist = {
  id: "doolittle",
  title: "doolittle",
  basedOn: "a test",
  songs: [song(1, "Debaser"), song(2, "Hey"), song(3, "Gouge Away")],
  savedAt: 0,
  updatedAt: 0,
};

let storage: Storage;
beforeEach(() => {
  storage = installMemoryStorage();
  storage.setItem("voober.saved", JSON.stringify({ [doolittle.id]: doolittle }));
});
afterEach(cleanup);


function storedTitles() {
  return JSON.parse(storage.getItem("voober.saved")!).doolittle.songs.map((s: { title: string }) => s.title);
}

function openPlaylist() {
  render(<SavedPlaylists />);
  fireEvent.click(screen.getByRole("button", { name: /Doolittle/ }));
}

describe("editing a saved playlist", () => {
  it("moves a song down and up, keeping it and keyboard focus", () => {
    openPlaylist();
    fireEvent.click(screen.getByRole("button", { name: "Move Debaser down" }));
    expect(storedTitles()).toEqual(["Hey", "Debaser", "Gouge Away"]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move Debaser down" }));

    // Reaching the top disables Up, so focus moves to Down.
    fireEvent.click(screen.getByRole("button", { name: "Move Debaser up" }));
    expect(storedTitles()).toEqual(["Debaser", "Hey", "Gouge Away"]);
    expect(screen.getByRole("button", { name: "Move Debaser up" })).toHaveProperty("disabled", true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move Debaser down" }));
  });

  it("removes a song, and Undo puts it back where it was", () => {
    openPlaylist();
    fireEvent.click(screen.getByRole("button", { name: "Remove Hey from this playlist" }));
    expect(storedTitles()).toEqual(["Debaser", "Gouge Away"]);
    expect(screen.getByText(/Removed “Hey”/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove Gouge Away from this playlist" }));

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(storedTitles()).toEqual(["Debaser", "Hey", "Gouge Away"]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove Hey from this playlist" }));
  });

  it("moves focus to the new last song when the last one is removed", () => {
    openPlaylist();
    fireEvent.click(screen.getByRole("button", { name: "Remove Gouge Away from this playlist" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove Hey from this playlist" }));
  });

  it("puts focus on Undo when only one song is left", () => {
    storage.setItem("voober.saved", JSON.stringify({ doolittle: { ...doolittle, songs: doolittle.songs.slice(0, 2) } }));
    openPlaylist();
    fireEvent.click(screen.getByRole("button", { name: "Remove Hey from this playlist" }));
    expect(screen.getByText("Removed “Hey”.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Undo" }));
  });

  it("keeps the last song: there's no Remove when only one is left", () => {
    storage.setItem("voober.saved", JSON.stringify({ doolittle: { ...doolittle, songs: [song(1, "Debaser")] } }));
    openPlaylist();
    expect(screen.queryByRole("button", { name: "Remove Debaser from this playlist" })).toBeNull();
  });
});
