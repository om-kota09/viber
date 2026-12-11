import { describe, expect, it } from "vitest";
import { orderByEnergy, parseEnergyArc } from "./energyOrder";

describe("parseEnergyArc", () => {
  it("reads ways of asking for a build", () => {
    for (const text of ["make it build", "Build up!", "start slow and build", "calm to hype", "ramp it up", "Please make the playlist build gradually"]) {
      expect(parseEnergyArc(text), text).toBe("build");
    }
  });

  it("reads ways of asking to wind down", () => {
    for (const text of ["wind down", "make it wind down", "end calm", "start strong", "hype to chill", "cool it down at the end", "slow down at the end", "cool down at the end please"]) {
      expect(parseEnergyArc(text), text).toBe("wind down");
    }
  });

  it("reads ways of asking for a peak in the middle", () => {
    for (const text of ["peak in the middle", "Build up then wind down!", "start and end calm", "make it peak halfway through", "rise and fall"]) {
      expect(parseEnergyArc(text), text).toBe("peak");
    }
  });

  it("leaves other Refine it words alone", () => {
    for (const text of ["calmer", "more upbeat", "no rap", "keep the first 5", "chill", "no Drake", "slow", "calm down", "get more energetic", "slow down", "slow down please", "cool down", "warm up"]) {
      expect(parseEnergyArc(text), text).toBeNull();
    }
  });
});

describe("orderByEnergy", () => {
  const songs = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  const energies = new Map([
    [1, 0.8],
    [2, 0.2],
    [4, 0.5],
    [5, 0.2],
  ]);
  const ids = (tracks: { id: number }[]) => tracks.map((track) => track.id);

  it("goes calmest to most energetic for a build, keeping ties in their old order", () => {
    const { tracks, unmeasured } = orderByEnergy(songs, energies, "build");
    expect(ids(tracks)).toEqual([2, 5, 4, 1, 3]);
    expect(unmeasured).toBe(1);
  });

  it("goes most energetic first to wind down, with unmeasured songs still last", () => {
    expect(ids(orderByEnergy(songs, energies, "wind down").tracks)).toEqual([1, 4, 2, 5, 3]);
  });

  it("rises to the most energetic song in the middle and falls again for a peak", () => {
    const seven = [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id }));
    const levels = new Map(seven.map(({ id }) => [id, id / 10]));
    const { tracks } = orderByEnergy(seven, levels, "peak");
    expect(ids(tracks)).toEqual([1, 3, 5, 7, 6, 4, 2]);
    // Unmeasured songs still go last, not into the hill.
    expect(ids(orderByEnergy(songs, energies, "peak").tracks)).toEqual([2, 4, 1, 5, 3]);
  });

  it("keeps every song, even when none could be measured", () => {
    const { tracks, unmeasured } = orderByEnergy(songs, new Map(), "build");
    expect(ids(tracks)).toEqual([1, 2, 3, 4, 5]);
    expect(unmeasured).toBe(5);
  });
});
