// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RecommendedTrack } from "@/lib/recommend";
import EnergyShape from "./EnergyShape";
import type { SongSounds } from "./useSongSounds";

afterEach(cleanup);

const song = (id: number): RecommendedTrack => ({
  id,
  title: `Song ${id}`,
  artist: `Artist ${id}`,
  album: "Album",
  artworkUrl: null,
  previewUrl: null,
  deezerUrl: `https://www.deezer.com/track/${id}`,
  durationSeconds: 200,
  explicit: false,
  playlistHits: 2,
  fitScore: 0.75,
  fitLabel: "Good fit",
  reason: "In 2 listener playlists",
  sourcePlaylists: [],
});

const songs = [1, 2, 3, 4, 5].map(song);

function measured(energies: Record<number, number | null>): SongSounds {
  return {
    status: "done",
    sounds: new Map(
      Object.entries(energies).map(([id, energy]) => [
        Number(id),
        energy === null ? "unmeasured" : { energy, valence: 0.5, tempo: 85 },
      ]),
    ),
  };
}

function show(sounds: SongSounds, overrides: Partial<Parameters<typeof EnergyShape>[0]> = {}) {
  const props = { songs, sounds, playingId: null, onPlay: vi.fn(), arc: null, onArc: vi.fn(), ...overrides };
  const view = render(<EnergyShape {...props} />);
  return { ...props, ...view };
}

describe("EnergyShape", () => {
  it("is a picture named by the sentence describing its shape", () => {
    show(measured({ 1: 0.1, 2: 0.3, 3: 0.5, 4: null, 5: 0.9 }));
    expect(screen.getByRole("img", { name: "Builds from calm to high-energy · 4 of 5 measured" })).toBeTruthy();
    // The dots aren't tab stops: the song list is the keyboard path.
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Build", "Wind down", "Peak"]);
  });

  it("marks the unmeasured song hollow and plays a song when its dot is clicked", () => {
    const { onPlay, container } = show(measured({ 1: 0.1, 2: 0.3, 3: 0.5, 4: null, 5: 0.9 }), { playingId: 5 });
    const dots = container.querySelectorAll<HTMLElement>("[aria-hidden=true] > span");
    expect(dots).toHaveLength(5);
    expect(dots[3].hasAttribute("data-unmeasured")).toBe(true);
    expect(container.querySelectorAll("[data-unmeasured]")).toHaveLength(1);
    expect(dots[4].hasAttribute("data-playing")).toBe(true);
    fireEvent.click(dots[0]);
    expect(onPlay).toHaveBeenCalledWith(songs[0]);
  });

  it("shows a song's place, title, energy and tempo when the pointer is on its dot", () => {
    const { container } = show(measured({ 1: 0.1, 2: 0.3, 3: 0.62, 4: null, 5: 0.9 }));
    const dots = container.querySelectorAll<HTMLElement>("[aria-hidden=true] > span");
    fireEvent.mouseEnter(dots[2]);
    expect(screen.getByText("3 · Song 3 · energy 0.62 · 85 BPM")).toBeTruthy();
    fireEvent.mouseEnter(dots[3]);
    expect(screen.getByText("4 · Song 4 · not measured")).toBeTruthy();
  });

  it("orders the songs with Build, Wind down and Peak, showing the current one pressed", () => {
    const { onArc } = show(measured({ 1: 0.1, 2: 0.3, 3: 0.5, 4: 0.7, 5: 0.9 }), { arc: "build" });
    expect(screen.getByRole("button", { name: "Build" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Peak" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Wind down" }));
    expect(onArc).toHaveBeenCalledWith("wind down");
  });

  it("says it's measuring while the answer is on its way, keeping the buttons", () => {
    show({ status: "loading" });
    expect(screen.getByText("Measuring how these songs sound…")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByRole("button", { name: "Build" })).toBeTruthy();
  });

  it("shows a quiet line and no buttons when fewer than 4 songs were measured, or it failed", () => {
    show(measured({ 1: 0.1, 2: 0.3, 3: 0.5, 4: null, 5: null }));
    expect(screen.getByText("Couldn't measure these songs right now")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    show({ status: "error" });
    expect(screen.getByText("Couldn't measure these songs right now")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
