import { describe, expect, it } from "vitest";
import { POST } from "./route";

function postVote(body: string) {
  return POST(
    new Request("http://localhost/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
  );
}

describe("the vote route refuses bodies that aren't a vote", () => {
  it.each([
    ["not JSON", "{oops"],
    ["null", "null"],
    ["a number", "5"],
    ["a string", JSON.stringify("like")],
    ["a list", JSON.stringify([3135556, "Daft Punk", null, "like"])],
    ["a list of votes", JSON.stringify([{ trackId: 3135556, artist: "Daft Punk", from: null, to: "like" }])],
  ])("answers %s with its own 400 message, not a server error", async (_kind, body) => {
    const response = await postVote(body);
    expect(response.status).toBe(400);
    expect(typeof (await response.json()).error).toBe("string");
  });

  it("refuses a vote with a missing or bad field", async () => {
    for (const vote of [
      { artist: "Daft Punk", from: null, to: "like" },
      { trackId: -1, artist: "Daft Punk", from: null, to: "like" },
      { trackId: 3135556, artist: "  ", from: null, to: "like" },
      { trackId: 3135556, artist: "Daft Punk", from: null, to: "love" },
      { trackId: 3135556, artist: "Daft Punk", from: "like", to: "like" },
    ]) {
      expect((await postVote(JSON.stringify(vote))).status, JSON.stringify(vote)).toBe(400);
    }
  });
});
