import { describe, expect, it } from "vitest";
import { addDays, dayKey, isEventKind, recentDays, summarize, type AnalyticsSnapshot } from "./analytics";

describe("days", () => {
  it("counts days in Chicago time, so late evening is still today there", () => {
    // 03:30 UTC on Dec 8 is 21:30 on Dec 7 in Chicago.
    expect(dayKey(new Date("2026-12-08T03:30:00Z"))).toBe("2026-12-07");
    expect(dayKey(new Date("2026-12-08T07:00:00Z"))).toBe("2026-12-08");
  });

  it("steps across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(recentDays("2026-12-02", 3)).toEqual(["2026-12-02", "2026-12-01", "2026-11-30"]);
  });

  it("accepts only known event kinds", () => {
    expect(isEventKind("playlist")).toBe(true);
    expect(isEventKind("purchase")).toBe(false);
    expect(isEventKind(3)).toBe(false);
  });
});

describe("summarize", () => {
  const today = "2026-12-20";

  it("shows today's counts and visitors, with empty days as zeros", () => {
    const snapshot: AnalyticsSnapshot = {
      days: { [today]: { counts: { playlist: 1, save: 1 }, visitors: ["om"] } },
      firstSeen: { om: today },
    };
    const summary = summarize(snapshot, today);
    expect(summary.days).toHaveLength(30);
    expect(summary.days[0]).toMatchObject({ day: today, visitors: 1, newVisitors: 1 });
    expect(summary.days[0].counts).toMatchObject({ playlist: 1, save: 1, like: 0 });
    expect(summary.days[1]).toMatchObject({ visitors: 0, newVisitors: 0 });
    expect(summary.totals.playlist).toBe(1);
    expect(summary.visitors).toBe(1);
  });

  it("counts a visitor once across the window, however many days they came", () => {
    const snapshot: AnalyticsSnapshot = {
      days: {
        [today]: { counts: { visit: 1 }, visitors: ["a"] },
        [addDays(today, -1)]: { counts: { visit: 2 }, visitors: ["a", "b"] },
      },
      firstSeen: { a: addDays(today, -1), b: addDays(today, -1) },
    };
    const summary = summarize(snapshot, today);
    expect(summary.visitors).toBe(2);
    expect(summary.days[0].newVisitors).toBe(0);
    expect(summary.totals.visit).toBe(3);
  });

  it("finds who came back within a week, only among visitors whose week is over", () => {
    const tenDaysAgo = addDays(today, -10);
    const snapshot: AnalyticsSnapshot = {
      days: {
        [tenDaysAgo]: { counts: {}, visitors: ["returner", "oneTime", "regular"] },
        [addDays(tenDaysAgo, 3)]: { counts: {}, visitors: ["returner"] },
        // Back after 9 days: too late to count as a 7-day return.
        [addDays(tenDaysAgo, 9)]: { counts: {}, visitors: ["oneTime"] },
        // First seen 3 days ago: their week isn't over, so they're left out.
        [addDays(today, -3)]: { counts: {}, visitors: ["newcomer"] },
      },
      // "regular" was first seen before this window's day, so isn't new that day.
      firstSeen: { returner: tenDaysAgo, oneTime: tenDaysAgo, regular: "2026-10-01", newcomer: addDays(today, -3) },
    };
    expect(summarize(snapshot, today).returnRate).toEqual({ cohort: 2, returned: 1 });
  });
});
