import { describe, expect, it } from "vitest";
import { playlistName, titleCase } from "./playlistName";

describe("titleCase", () => {
  it("capitalises each word but keeps small words lowercase in the middle", () => {
    expect(titleCase("late night drive")).toBe("Late Night Drive");
    expect(titleCase("songs for the road")).toBe("Songs for the Road");
    expect(titleCase("the end of the night")).toBe("The End of the Night");
    expect(titleCase("  music   to study to ")).toBe("Music to Study To");
  });

  it("leaves text with its own capitals as typed", () => {
    expect(titleCase("Drake + SZA")).toBe("Drake + SZA");
    expect(titleCase("lofi for DnD")).toBe("lofi for DnD");
  });

  it("keeps emoji and numbers", () => {
    expect(titleCase("2000s throwbacks 🔥")).toBe("2000s Throwbacks 🔥");
  });
});

describe("playlistName", () => {
  it("adds a phrase for the Feel the songs were picked for", () => {
    expect(playlistName({ vibe: "rainy sunday morning", feeling: "acoustic" })).toBe("Rainy Sunday Morning, Unplugged");
    expect(playlistName({ vibe: "gym hype", feeling: "upbeat" })).toBe("Gym Hype, Turned Up");
  });

  it("is just the title with no Feel", () => {
    expect(playlistName({ vibe: "late night drive" })).toBe("Late Night Drive");
  });
});
