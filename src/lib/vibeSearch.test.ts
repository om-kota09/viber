import { describe, expect, it } from "vitest";
import { MAX_SHORT_PHRASE_SEARCHES, MAX_SHORTER_SEARCHES, shorterSearches, shortPhraseSearches } from "./vibeSearch";

describe("shorterSearches", () => {
  it("drops the words that describe the request, then tries fewer words, longest first", () => {
    expect(shorterSearches("songs for a late night drive in the rain")).toEqual([
      "late night drive rain",
      "late night drive",
      "night drive rain",
      "late night",
      "night drive",
      "drive rain",
    ]);
  });

  it("gets down to single words for short phrases", () => {
    expect(shorterSearches("I just got dumped")).toEqual(["dumped"]);
    expect(shorterSearches("feeling nostalgic about high school")).toEqual([
      "nostalgic high school",
      "nostalgic high",
      "high school",
      "nostalgic",
      "high",
      "school",
    ]);
  });

  it("never repeats the vibe itself, and tries at most a few", () => {
    expect(shorterSearches("chill")).toEqual([]);
    expect(shorterSearches("the")).toEqual([]);
    expect(shorterSearches("one two three four five six seven").length).toBe(MAX_SHORTER_SEARCHES);
  });

  it("ignores punctuation and capitals", () => {
    expect(shorterSearches("Studying for finals @ 2AM!!")[0]).toBe("studying finals 2am");
  });
});

describe("shortPhraseSearches", () => {
  it("reaches the two- and three-word phrases a long vibe's first round never gets to", () => {
    const vibe = "road trip with friends across the desert in summer";
    const firstRound = shorterSearches(vibe);
    expect(firstRound).not.toContain("road trip");
    const phrases = shortPhraseSearches(vibe, firstRound);
    expect(phrases).toEqual([
      "road trip friends",
      "trip friends across",
      "friends across desert",
      "across desert summer",
      "road trip",
      "trip friends",
      "friends across",
      "across desert",
    ]);
    expect(phrases.length).toBeLessThanOrEqual(MAX_SHORT_PHRASE_SEARCHES);
  });

  it("leaves out phrases already tried, and a link's pieces count as words", () => {
    const vibe = "late night drive https://example.com/my-favourite-playlist-ever";
    const phrases = shortPhraseSearches(vibe, shorterSearches(vibe));
    expect(phrases).toContain("late night drive");
    expect(shortPhraseSearches("late night drive rain", ["late night drive"])).not.toContain("late night drive");
  });
});
