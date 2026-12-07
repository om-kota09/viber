// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import type { SavedPlaylist } from "./library";
import SavedPlaylists from "./SavedPlaylists";

const roadTrip: SavedPlaylist = {
  id: "road-trip",
  title: "road trip · Calm",
  basedOn: "15 listener playlists",
  songs: [
    {
      id: 1,
      title: "Where Is My Mind?",
      artist: "Pixies",
      album: "Surfer Rosa",
      artworkUrl: null,
      previewUrl: null,
      deezerUrl: "https://www.deezer.com/track/1",
      durationSeconds: 229,
      explicit: false,
    },
  ],
  savedAt: 0,
  updatedAt: 0,
};

beforeEach(() => {
  installMemoryStorage().setItem("voober.saved", JSON.stringify({ [roadTrip.id]: roadTrip }));
});
afterEach(cleanup);

describe("SavedPlaylists", () => {
  it("says 1 song, not 1 songs", () => {
    render(<SavedPlaylists />);
    expect(screen.getByText(/^1 song · 4 min/)).toBeTruthy();
  });

  it("keeps keyboard focus nearby when Delete and Undo make its button disappear", () => {
    render(<SavedPlaylists />);
    fireEvent.click(screen.getByRole("button", { name: "Delete road trip · Calm" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Undo" }));

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Road trip · Calm/ }));
  });

  it("puts focus back on Rename after saving, cancelling or pressing Escape", () => {
    render(<SavedPlaylists />);
    const rename = () => screen.getByRole("button", { name: "Rename road trip · Calm" });

    fireEvent.click(rename());
    fireEvent.keyDown(screen.getByLabelText("New name for this playlist"), { key: "Escape" });
    expect(document.activeElement).toBe(rename());

    fireEvent.click(rename());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(rename());

    fireEvent.click(rename());
    fireEvent.change(screen.getByLabelText("New name for this playlist"), { target: { value: "Drive Mix" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Rename Drive Mix" }));
  });
});
