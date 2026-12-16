import { describe, expect, it } from "vitest";
import { describeEnergyShape, energyPoints, lineRuns } from "./energyShape";

describe("describeEnergyShape", () => {
  it("says a playlist builds when it rises to its most energetic song at the end", () => {
    expect(describeEnergyShape([0.2, 0.3, 0.4, 0.6, 0.8, 0.9])).toBe("Builds from calm to high-energy · 6 of 6 measured");
  });

  it("says a playlist winds down when it falls from its peak at the start", () => {
    expect(describeEnergyShape([0.9, 0.8, 0.6, 0.4, 0.3, 0.2])).toBe("Winds down from high-energy to calm · 6 of 6 measured");
  });

  it("names the song a playlist peaks at in the middle", () => {
    expect(describeEnergyShape([0.2, 0.3, 0.5, 0.6, 0.7, 0.9, 0.6, 0.5, 0.45])).toBe(
      "Starts calm, peaks at song 6, ends mid-energy · 9 of 9 measured",
    );
  });

  it("calls a playlist with little difference between its songs one level throughout", () => {
    expect(describeEnergyShape([0.5, 0.55, 0.6, 0.52])).toBe("Stays mid-energy throughout · 4 of 4 measured");
  });

  it("counts unmeasured songs in the song numbers and says how many were measured", () => {
    expect(describeEnergyShape([0.2, null, 0.3, 0.5, 0.9, 0.6, 0.5, 0.45])).toBe(
      "Starts calm, peaks at song 5, ends mid-energy · 7 of 8 measured",
    );
  });
});

describe("energyPoints and lineRuns", () => {
  it("puts each song's dot by its place and energy, top for the most energetic", () => {
    const points = energyPoints([
      { energy: 1, valence: 0.8 },
      { energy: 0, valence: 0.2 },
      { energy: 0.5 },
    ]);
    expect(points).toEqual([
      { x: 0, y: 0, measured: true, valence: 0.8 },
      { x: 0.5, y: 1, measured: true, valence: 0.2 },
      { x: 1, y: 0.5, measured: true, valence: null },
    ]);
  });

  it("puts an unmeasured song hollow on the baseline and breaks the line there, never joining across it", () => {
    const points = energyPoints([{ energy: 0.2, valence: 0.5 }, { energy: 0.8, valence: 0.5 }, null, { energy: 0.6, valence: 0.5 }, { energy: 0.4, valence: 0.5 }]);
    expect(points[2]).toEqual({ x: 0.5, y: 1, measured: false, valence: null });
    const runs = lineRuns(points);
    expect(runs).toEqual([points.slice(0, 2), points.slice(3)]);
    expect(runs.flat()).not.toContain(points[2]);
  });

  it("draws no line to or from a lone measured song between unmeasured ones", () => {
    const points = energyPoints([null, { energy: 0.5, valence: 0.5 }, null]);
    expect(lineRuns(points)).toEqual([]);
  });
});
