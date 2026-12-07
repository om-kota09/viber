import { describe, expect, it } from "vitest";
import { inShuffledOrder, shuffledIds } from "./shuffle";

describe("shuffledIds", () => {
  it("keeps every id exactly once", () => {
    const ids = [1, 2, 3, 4, 5, 6, 7, 8];
    expect([...shuffledIds(ids)].sort((a, b) => a - b)).toEqual(ids);
  });

  it("follows the random numbers it's given", () => {
    // With fixed "random" numbers, the order is predictable.
    expect(shuffledIds([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
    expect(shuffledIds([1, 2, 3, 4], () => 0.999)).toEqual([1, 2, 3, 4]);
  });

  it("doesn't change the list it was given", () => {
    const ids = [1, 2, 3];
    shuffledIds(ids, () => 0);
    expect(ids).toEqual([1, 2, 3]);
  });
});

describe("inShuffledOrder", () => {
  const song = (id: number) => ({ id });
  const ids = (songs: { id: number }[]) => songs.map((s) => s.id);

  it("puts the songs in the shuffled order", () => {
    expect(ids(inShuffledOrder([1, 2, 3].map(song), [3, 1, 2]))).toEqual([3, 1, 2]);
  });

  it("plays songs added since at the end, and skips songs removed since", () => {
    // 2 was trashed; 4 and 5 were added with "Add more".
    expect(ids(inShuffledOrder([1, 3, 4, 5].map(song), [3, 2, 1]))).toEqual([3, 1, 4, 5]);
  });
});
