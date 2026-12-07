import { describe, expect, it } from "vitest";
import { ACTIVITIES, composeVibe, FEELINGS } from "./vibeHelper";

const gym = ACTIVITIES.find((choice) => choice.label === "at the gym")!;
const sad = FEELINGS.find((choice) => choice.label === "sad")!;

describe("composeVibe", () => {
  it("writes two taps the way listeners name playlists, feeling first", () => {
    expect(composeVibe(gym, sad)).toBe("sad gym");
  });

  it("works with just one choice, and is empty with none", () => {
    expect(composeVibe(gym, null)).toBe("gym");
    expect(composeVibe(null, sad)).toBe("sad");
    expect(composeVibe(null, null)).toBe("");
  });

  it("offers no two choices that would write the same word", () => {
    const words = [...ACTIVITIES, ...FEELINGS].map((choice) => choice.word);
    expect(new Set(words).size).toBe(words.length);
  });
});
