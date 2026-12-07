import { describe, expect, it } from "vitest";
import { applyVote, emptyFeedback, feedbackBoost } from "./feedback";

describe("applyVote", () => {
  it("counts a like against the song and its artist", () => {
    const totals = applyVote(emptyFeedback(), 1, "Kavinsky", null, "like");
    expect(totals.songs["1"]).toEqual({ likes: 1, dislikes: 0 });
    expect(totals.artists["kavinsky"]).toEqual({ likes: 1, dislikes: 0 });
  });

  it("moves a vote when a listener switches from like to dislike, and removes it when taken back", () => {
    const liked = applyVote(emptyFeedback(), 1, "Kavinsky", null, "like");
    const switched = applyVote(liked, 1, "Kavinsky", "like", "dislike");
    expect(switched.songs["1"]).toEqual({ likes: 0, dislikes: 1 });

    const takenBack = applyVote(switched, 1, "Kavinsky", "dislike", null);
    expect(takenBack.songs["1"]).toEqual({ likes: 0, dislikes: 0 });
  });
});

describe("feedbackBoost", () => {
  it("raises liked songs, lowers disliked ones, and caps how far votes can move a song", () => {
    let totals = emptyFeedback();
    for (let i = 0; i < 10; i++) totals = applyVote(totals, 1, "Kavinsky", null, "like");
    totals = applyVote(totals, 2, "M83", null, "dislike");

    expect(feedbackBoost(totals, 1, "Kavinsky")).toBe(3.75);
    expect(feedbackBoost(totals, 2, "M83")).toBe(-1.25);
    expect(feedbackBoost(totals, 3, "Kavinsky")).toBe(0.75);
    expect(feedbackBoost(totals, 4, "Nobody")).toBe(0);
  });
});
