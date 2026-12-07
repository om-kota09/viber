import { describe, expect, it } from "vitest";
import { MOODS, randomVibe, vibeForTime } from "./moods";

describe("randomVibe", () => {
  it("picks one of the checked ready-made vibes", () => {
    const all = MOODS.flatMap((group) => group.vibes);
    expect(all).toContain(randomVibe(null, () => 0));
    expect(all).toContain(randomVibe(null, () => 0.999));
  });

  it("never repeats the one you just got", () => {
    for (let i = 0; i < 50; i++) {
      expect(randomVibe("gym hype")).not.toBe("gym hype");
    }
  });
});

describe("vibeForTime", () => {
  // October 2026: the 26th is a Monday, the 30th a Friday, the 31st a Saturday.
  const at = (day: number, hour: number) => vibeForTime(new Date(2026, 9, day, hour, 30));

  it("suggests by the time of day and names the moment", () => {
    expect(at(26, 7)).toEqual({ vibe: "early morning coffee", when: "Mon morning" });
    expect(at(26, 14)).toEqual({ vibe: "chill study", when: "Mon afternoon" });
    expect(at(26, 18)).toEqual({ vibe: "cooking dinner", when: "Mon evening" });
    expect(at(26, 22)).toEqual({ vibe: "late night drive", when: "Mon night" });
    expect(at(27, 2)).toEqual({ vibe: "3am thoughts", when: "Late at night" });
  });

  it("calls late morning morning, though it already suggests the afternoon's vibe", () => {
    expect(at(26, 10)).toEqual({ vibe: "chill study", when: "Mon morning" });
    expect(at(26, 11)).toEqual({ vibe: "chill study", when: "Mon morning" });
    expect(at(26, 12)).toEqual({ vibe: "chill study", when: "Mon afternoon" });
  });

  it("knows weekends and Friday nights are different", () => {
    expect(at(31, 9).vibe).toBe("sunday morning");
    expect(at(31, 13).vibe).toBe("feel good");
    expect(at(30, 19).vibe).toBe("pregame");
  });

  it("only suggests checked ready-made vibes", () => {
    const all = MOODS.flatMap((group) => group.vibes);
    for (let day = 25; day <= 31; day++) {
      for (let hour = 0; hour < 24; hour++) {
        expect(all).toContain(at(day, hour).vibe);
      }
    }
  });
});
