import { describe, expect, it } from "vitest";
import { applyRefinement, parseRefinement } from "./refine";
import { refinementFromClaude, validRefinePlan, type RefinePlan } from "./refinePlan";
import { NO_TUNING } from "./tune";

/** An answer that changes nothing, to change one field of at a time. */
function plan(changes: Partial<RefinePlan> = {}): RefinePlan {
  return {
    reset: false,
    skipGenres: [],
    onlyGenre: "unchanged",
    blockArtists: [],
    decade: "unchanged",
    cleanOnly: "unchanged",
    originalsOnly: "unchanged",
    mix: "unchanged",
    feeling: "unchanged",
    notUnderstood: [],
    ...changes,
  };
}

describe("refinementFromClaude", () => {
  it("makes the same settings and note as the rule-based parser for words both understand", () => {
    const text = "no rap, only 90s, calmer, clean, no remixes, deep cuts, no Drake";
    const claude = refinementFromClaude(
      plan({
        skipGenres: ["rap"],
        decade: "1990",
        feeling: "calm",
        cleanOnly: "yes",
        originalsOnly: "yes",
        mix: "deep",
        blockArtists: ["Drake"],
      }),
      text,
    );
    const rules = parseRefinement(text);
    expect(claude).not.toBeNull();
    expect(applyRefinement(NO_TUNING, claude!)).toEqual(applyRefinement(NO_TUNING, rules));
    expect([...claude!.understood].sort()).toEqual([...rules.understood].sort());
  });

  it("reads words the rule-based parser can't", () => {
    const text = "something for a rainy drive, nothing too loud";
    expect(parseRefinement(text).understood).toEqual([]);
    const claude = refinementFromClaude(plan({ feeling: "calm", notUnderstood: ["something for a rainy drive"] }), text);
    expect(claude?.feeling).toBe("calm");
    expect(claude?.understood).toEqual(["calmer songs"]);
    expect(claude?.notUnderstood).toEqual(["something for a rainy drive"]);
  });

  it("clears settings for 'any' and starts over for reset", () => {
    const claude = refinementFromClaude(plan({ reset: true, decade: "any", onlyGenre: "any", mix: "any" }), "start over, any era");
    expect(claude).toMatchObject({ reset: true, decade: null, onlyGenreId: null, mix: null });
    expect(claude?.understood).toEqual(["started over", "any genre", "any era", "hits and deep cuts"]);
  });

  it("is null when the answer changes nothing, so the rule-based parser explains instead", () => {
    expect(refinementFromClaude(plan({ notUnderstood: ["more like a movie"] }), "more like a movie")).toBeNull();
  });
});

describe("validRefinePlan", () => {
  const text = "no Drake, only 90s, less rap";

  it("accepts an answer that fits the schema", () => {
    expect(validRefinePlan(plan({ blockArtists: ["drake"], decade: "1990", skipGenres: ["rap"] }), text)).not.toBeNull();
  });

  it.each([
    ["a genre Viber doesn't know", { skipGenres: ["vaporwave"] }],
    ["a kept genre Viber doesn't know", { onlyGenre: "polka" }],
    ["a decade Viber doesn't offer", { decade: "1950" }],
    ["a decade as a number", { decade: 1990 }],
    ["a feeling Viber doesn't offer", { feeling: "angry" }],
    ["a popularity Viber doesn't offer", { mix: "trending" }],
    ["a yes/no that isn't one", { cleanOnly: true }],
    ["reset as text", { reset: "yes" }],
    ["an artist that wasn't typed", { blockArtists: ["Kanye West"] }],
    ["a genre given as an artist", { blockArtists: ["rap"] }],
    ["an artist name with odd characters", { blockArtists: ["<script>"] }],
    ["more artists than can be blocked", { blockArtists: Array.from({ length: 11 }, () => "Drake") }],
    ["a part not understood that wasn't typed", { notUnderstood: ["play some Beatles"] }],
    ["a list that isn't a list", { skipGenres: "rap" }],
  ])("rejects %s", (_, change) => {
    expect(validRefinePlan({ ...plan(), ...change }, text)).toBeNull();
  });

  it("rejects extra or missing fields", () => {
    expect(validRefinePlan({ ...plan(), tempo: 120 }, text)).toBeNull();
    const missing: Record<string, unknown> = { ...plan() };
    delete missing.mix;
    expect(validRefinePlan(missing, text)).toBeNull();
  });

  it("rejects anything that isn't an object", () => {
    expect(validRefinePlan(null, text)).toBeNull();
    expect(validRefinePlan([plan()], text)).toBeNull();
    expect(validRefinePlan("calmer", text)).toBeNull();
  });
});
