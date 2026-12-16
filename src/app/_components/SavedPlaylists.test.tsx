// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import type { SavedPlaylist } from "./library";
import SavedPlaylists from "./SavedPlaylists";

// The empty page's Surprise me goes through Next's router.
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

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
    // With nothing saved, the page says how playlists get here and offers a way to make one.
    expect(screen.getByText("No saved playlists yet. Press Save on any playlist to keep it here.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Surprise me" }));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/vibe\?v=/));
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

  it("shows “Couldn't copy” under the playlist it happened to, as an alert, and not under the next", async () => {
    const gym: SavedPlaylist = { ...roadTrip, id: "gym", title: "gym hype" };
    installMemoryStorage().setItem("voober.saved", JSON.stringify({ [roadTrip.id]: roadTrip, [gym.id]: gym }));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new DOMException("denied", "NotAllowedError")) },
      configurable: true,
    });
    render(<SavedPlaylists />);

    fireEvent.click(screen.getByRole("button", { name: /Road trip/ }));
    fireEvent.click(screen.getByRole("button", { name: /Share/ }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy song list" })));
    expect(screen.getByRole("alert").textContent).toBe("Couldn't copy here; your browser blocked it.");

    fireEvent.click(screen.getByRole("button", { name: /Gym hype/ }));
    fireEvent.click(screen.getByRole("button", { name: /Share/ }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
