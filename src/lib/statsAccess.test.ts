import { describe, expect, it } from "vitest";
import { hasStatsCookie, isStatsKey, statsCookieValue } from "./statsAccess";

describe("stats access", () => {
  it("lets in only the exact key", () => {
    expect(isStatsKey("correct horse", "correct horse")).toBe(true);
    expect(isStatsKey("correct hors", "correct horse")).toBe(false);
    expect(isStatsKey("", "correct horse")).toBe(false);
  });

  it("lets nobody in when no key is set, even with an empty guess", () => {
    expect(isStatsKey("", undefined)).toBe(false);
    expect(isStatsKey("", "")).toBe(false);
    expect(hasStatsCookie(statsCookieValue(""), "")).toBe(false);
  });

  it("keeps a cookie that isn't the key, and stops working when the key changes", () => {
    const cookie = statsCookieValue("old key");
    expect(cookie).not.toContain("old key");
    expect(hasStatsCookie(cookie, "old key")).toBe(true);
    expect(hasStatsCookie(cookie, "new key")).toBe(false);
    expect(hasStatsCookie(undefined, "old key")).toBe(false);
  });
});
