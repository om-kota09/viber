import { describe, expect, it } from "vitest";
import { parseSlotEdit } from "./refineSlots";

const kept = (text: string, length = 12) => parseSlotEdit(text, length)?.keep ?? null;

describe("parseSlotEdit", () => {
  it("keeps the first few songs", () => {
    expect(kept("keep the first 5, replace the rest")).toEqual([1, 2, 3, 4, 5]);
    expect(kept("Keep the first five and swap the rest.")).toEqual([1, 2, 3, 4, 5]);
    expect(kept("keep top 3 songs")).toEqual([1, 2, 3]);
    expect(kept("replace everything after song 8")).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("keeps the last few, or named songs", () => {
    expect(kept("keep the last 2")).toEqual([11, 12]);
    expect(kept("keep songs 3 and 7")).toEqual([3, 7]);
    expect(kept("keep 1, 4 & 9, replace the others")).toEqual([1, 4, 9]);
    expect(kept("keep songs 2-4")).toEqual([2, 3, 4]);
  });

  it("swaps a range, named songs, or the first or last few", () => {
    expect(kept("swap songs 4-6")).toEqual([1, 2, 3, 7, 8, 9, 10, 11, 12]);
    expect(kept("replace tracks 4 to 6", 8)).toEqual([1, 2, 3, 7, 8]);
    expect(kept("change songs 2 and 10")).toEqual([1, 3, 4, 5, 6, 7, 8, 9, 11, 12]);
    expect(kept("replace the first 3", 6)).toEqual([4, 5, 6]);
    expect(kept("swap the last two", 6)).toEqual([1, 2, 3, 4]);
  });

  it("works in halves, rounding the first half up", () => {
    expect(kept("replace the second half", 7)).toEqual([1, 2, 3, 4]);
    expect(kept("keep the first half", 7)).toEqual([1, 2, 3, 4]);
    expect(kept("redo the first half", 6)).toEqual([4, 5, 6]);
  });

  it("ignores songs past the end of the playlist", () => {
    expect(kept("keep the first 20", 4)).toEqual([1, 2, 3, 4]);
    expect(kept("swap songs 3-30", 5)).toEqual([1, 2]);
  });

  it("says when none of the songs named is in the playlist, instead of swapping them all", () => {
    for (const text of ["keep songs 13-15", "keep the first 0", "swap songs 20 and 21", "replace everything after 12"]) {
      expect(parseSlotEdit(text, 12), text).toEqual({ keep: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], noneThere: true });
    }
    expect(parseSlotEdit("keep songs 12-15", 12)).toEqual({ keep: [12] });
  });

  it("reads “keep only 5” as the first five, and “keep only song 5” as that one", () => {
    expect(kept("keep only 5")).toEqual([1, 2, 3, 4, 5]);
    expect(kept("Keep just three songs, swap the rest")).toEqual([1, 2, 3]);
    expect(kept("keep only song 5")).toEqual([5]);
    expect(kept("keep only 5 and 7")).toEqual([5, 7]);
  });

  it("leaves other Refine it words alone", () => {
    expect(kept("no rap, only 90s")).toBeNull();
    expect(kept("more upbeat")).toBeNull();
    expect(kept("keep it chill")).toBeNull();
    expect(kept("no songs over 5 minutes")).toBeNull();
    expect(kept("replace drake")).toBeNull();
  });
});
