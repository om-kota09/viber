import { describe, expect, it } from "vitest";
import { NO_TUNING } from "./tune";
import { describeTuningChange } from "./tuneChange";

describe("describeTuningChange", () => {
  it("names one change the way Tune it shows it", () => {
    expect(describeTuningChange(NO_TUNING, { ...NO_TUNING, decade: 1990 })).toBe("90s");
    expect(describeTuningChange({ ...NO_TUNING, decade: 1990 }, NO_TUNING)).toBe("any era");
    expect(describeTuningChange(NO_TUNING, { ...NO_TUNING, feeling: "calm" })).toBe("Feel: Calm");
    expect(describeTuningChange(NO_TUNING, { ...NO_TUNING, blockedArtists: ["Drake"] })).toBe("Drake blocked");
    expect(describeTuningChange(NO_TUNING, { ...NO_TUNING, skipGenreIds: [152] })).toBe("a genre skipped");
  });

  it("joins two quick taps, and says “your new Tune it settings” for more", () => {
    expect(describeTuningChange(NO_TUNING, { ...NO_TUNING, decade: 1980, mix: "deep" })).toBe("80s and deep cuts");
    expect(describeTuningChange(NO_TUNING, { ...NO_TUNING, decade: 1980, mix: "deep", cleanOnly: true })).toBe(
      "your new Tune it settings",
    );
    expect(describeTuningChange(NO_TUNING, NO_TUNING)).toBe("your new Tune it settings");
  });
});
